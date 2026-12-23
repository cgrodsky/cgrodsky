import Foundation
import UIKit
import WebKit

/// Chat tools that let Claude drive a web view: the Browser tab ("browser") or the Windows 12 simulation
/// itself ("windows12"). Everything runs on the real views, so the user can watch.
extension AppState {
    static let targetProp: [String: Any] = ["type": "string", "enum": ["browser", "windows12"], "description": "browser = the Browser tab (the internet); windows12 = the running Windows 12 simulation on the Windows 12 tab. Default browser."]

    static let pageTools: [ClaudeTool] = [
        ClaudeTool(name: "web_search", description: "Search the web (DuckDuckGo) in the Browser tab and read the results page. Then page_click a result number or page_open a link.",
                   input: ["type": "object", "properties": ["query": ["type": "string"]], "required": ["query"]]),
        ClaudeTool(name: "page_open", description: "Open a URL in the Browser tab and read the page: title, text (up to 30,000 characters) and a numbered list of links and buttons for page_click.",
                   input: ["type": "object", "properties": ["url": ["type": "string"]], "required": ["url"]]),
        ClaudeTool(name: "page_read", description: "Read what is on screen right now: the Browser page or the Windows 12 simulation (its windows, taskbar, text, and numbered clickable things).",
                   input: ["type": "object", "properties": ["target": targetProp], "required": []]),
        ClaudeTool(name: "page_click", description: "Click a link, button or any clickable thing, by its number from the last page_read, or by its visible text.",
                   input: ["type": "object", "properties": ["target": targetProp, "number": ["type": "integer"], "text": ["type": "string"]], "required": []]),
        ClaudeTool(name: "page_type", description: "Type into a text field (matched by placeholder, name or label; the first visible field if not given) and optionally press Enter / submit.",
                   input: ["type": "object", "properties": ["target": targetProp, "field": ["type": "string"], "text": ["type": "string"], "submit": ["type": "boolean"]], "required": ["text"]]),
        ClaudeTool(name: "page_scroll", description: "Scroll the page: 'down', 'up', 'top' or 'bottom'.",
                   input: ["type": "object", "properties": ["target": targetProp, "direction": ["type": "string"]], "required": ["direction"]]),
        ClaudeTool(name: "page_screenshot", description: "Take a screenshot of the Browser page or of Windows 12 so you can see it (layout, pictures, anything the text misses).",
                   input: ["type": "object", "properties": ["target": targetProp], "required": []]),
        ClaudeTool(name: "page_run_js", description: "Run JavaScript on the page and get the result as text. In Windows 12 this is the most direct way to test things: for example `Object.keys(window.AppRegistry || {})` or `WM.createWindow(...)`. Keep it short and safe.",
                   input: ["type": "object", "properties": ["target": targetProp, "code": ["type": "string"]], "required": ["code"]]),
    ]

    static func pageStep(for name: String, input: [String: Any]) -> ChatStep? {
        let t = (input["target"] as? String ?? "browser") == "windows12" ? "Windows 12" : "the Browser"
        let tab = t == "Windows 12" ? 0 : 3
        switch name {
        case "web_search": return ChatStep(icon: "magnifyingglass", title: "Searching the web for \u{201C}\(input["query"] as? String ?? "")\u{201D}", tab: 3)
        case "page_open": return ChatStep(icon: "safari", title: "Opening \((input["url"] as? String ?? "").prefix(70)) in the Browser", tab: 3)
        case "page_read": return ChatStep(icon: "doc.text.magnifyingglass", title: "Reading \(t)", tab: tab)
        case "page_click":
            if let n = input["number"] as? Int { return ChatStep(icon: "hand.tap", title: "Clicking item \(n) in \(t)", tab: tab) }
            return ChatStep(icon: "hand.tap", title: "Clicking \u{201C}\(input["text"] as? String ?? "")\u{201D} in \(t)", tab: tab)
        case "page_type": return ChatStep(icon: "keyboard", title: "Typing \u{201C}\((input["text"] as? String ?? "").prefix(40))\u{201D} in \(t)", tab: tab)
        case "page_scroll": return ChatStep(icon: "arrow.up.and.down", title: "Scrolling \(input["direction"] as? String ?? "") in \(t)", tab: tab)
        case "page_screenshot": return ChatStep(icon: "camera.viewfinder", title: "Taking a screenshot of \(t)", tab: tab)
        case "page_run_js": return ChatStep(icon: "terminal", title: "Running JavaScript in \(t)", tab: tab)
        default: return nil
        }
    }

    static let pageToolNames: Set<String> = ["web_search", "page_open", "page_read", "page_click", "page_type", "page_scroll", "page_screenshot", "page_run_js"]

    private func webView(for input: [String: Any]) -> (WKWebView, Bool)? {
        if (input["target"] as? String ?? "browser") == "windows12" {
            guard let wv = win12WebView else { return nil }
            return (wv, true)
        }
        return (browser.webView, false)
    }

    /// Runs one page tool. Returns a String or an array of content blocks (text + image).
    func runPageTool(name: String, input: [String: Any]) async -> Any {
        guard let (wv, isWin12) = webView(for: input) else { return "Error: Windows 12 is not loaded yet (open the Windows 12 tab once)." }
        switch name {
        case "page_open":
            guard let raw = input["url"] as? String, let u = BrowserModel.url(from: raw.trimmingCharacters(in: .whitespaces)) ?? URL(string: raw) else { return "Error: a URL is required." }
            browser.error = nil
            browser.webView.load(URLRequest(url: u))
            await waitForPage(browser.webView)
            return await pageReport(browser.webView, isWin12: false)
        case "web_search":
            guard let q = input["query"] as? String, !q.isEmpty else { return "Error: query is required." }
            browser.go(q)
            await waitForPage(browser.webView)
            return await pageReport(browser.webView, isWin12: false)
        case "page_read":
            await waitForPage(wv)
            return await pageReport(wv, isWin12: isWin12)
        case "page_click":
            let n = input["number"] as? Int ?? 0
            let t = input["text"] as? String ?? ""
            guard n > 0 || !t.isEmpty else { return "Error: give a number or text." }
            let before = wv.url
            let r = await js(wv, Self.clickJS, args: [n, t]) as? String ?? "error"
            if r == "notfound" { return "Nothing on screen matches that. Read again and use a number from the list." }
            try? await Task.sleep(nanoseconds: 700_000_000)
            await waitForPage(wv)
            let moved = wv.url != before
            return "Clicked \(r.dropFirst(3)).\(moved ? " The page changed." : "")\n\n" + (await pageReport(wv, isWin12: isWin12))
        case "page_type":
            guard let text = input["text"] as? String else { return "Error: text is required." }
            let field = input["field"] as? String ?? ""
            let submit = input["submit"] as? Bool ?? false
            let r = await js(wv, Self.typeJS, args: [field, text, submit]) as? String ?? "error"
            if r == "notfound" { return "No text field found on screen." }
            if submit { try? await Task.sleep(nanoseconds: 800_000_000); await waitForPage(wv) }
            return "Typed it.\(submit ? " Submitted." : "")\n\n" + (await pageReport(wv, isWin12: isWin12))
        case "page_scroll":
            let d = (input["direction"] as? String ?? "down").lowercased()
            let code: String
            switch d {
            case "up": code = "window.scrollBy(0, -window.innerHeight*0.85)"
            case "top": code = "window.scrollTo(0,0)"
            case "bottom": code = "window.scrollTo(0,document.body.scrollHeight)"
            default: code = "window.scrollBy(0, window.innerHeight*0.85)"
            }
            _ = await js(wv, code + "; 'ok'", args: [])
            try? await Task.sleep(nanoseconds: 400_000_000)
            return await pageReport(wv, isWin12: isWin12, textLimit: 12_000)
        case "page_screenshot":
            guard let jpg = await screenshot(wv) else { return "Could not take a screenshot (is a page loaded?)." }
            let label = isWin12 ? "Windows 12 right now" : "\(wv.title ?? "") (\(wv.url?.absoluteString ?? ""))"
            return [
                ["type": "text", "text": "Screenshot of \(label):"],
                ["type": "image", "source": ["type": "base64", "media_type": "image/jpeg", "data": jpg.base64EncodedString()]],
            ] as [[String: Any]]
        case "page_run_js":
            guard let code = input["code"] as? String, !code.isEmpty else { return "Error: code is required." }
            let wrapped = "(function(){ try { var r = eval(__a[0]); if (r && typeof r.then === 'function') return 'Promise (result not awaited)'; if (r === undefined) return 'undefined'; try { return typeof r === 'string' ? r : JSON.stringify(r, null, 1); } catch (e) { return String(r); } } catch (e) { return 'Error: ' + (e && e.message ? e.message : String(e)); } })()"
            let r = await js(wv, wrapped, args: [code])
            var s = (r as? String) ?? (r.map { String(describing: $0) } ?? "undefined")
            if s.count > 20_000 { s = String(s.prefix(20_000)) + "\n…(cut)" }
            return s
        default:
            return "Error: unknown page tool."
        }
    }

    /// Waits until the web view has finished loading (up to 20 s) plus a moment for scripts to draw.
    private func waitForPage(_ wv: WKWebView) async {
        for _ in 0..<80 {
            if !wv.isLoading && !(wv === browser.webView && browser.loading) { break }
            try? await Task.sleep(nanoseconds: 250_000_000)
        }
        try? await Task.sleep(nanoseconds: 500_000_000)
    }

    private func js(_ wv: WKWebView, _ source: String, args: [Any]) async -> Any? {
        var code = source
        if let data = try? JSONSerialization.data(withJSONObject: args), let json = String(data: data, encoding: .utf8) {
            code = "var __a = \(json);\n" + source
        }
        return await withCheckedContinuation { (cont: CheckedContinuation<Any?, Never>) in
            wv.evaluateJavaScript(code) { value, _ in cont.resume(returning: value) }
        }
    }

    private func pageReport(_ wv: WKWebView, isWin12: Bool, textLimit: Int = 30_000) async -> String {
        if !isWin12, let e = browser.error { return "The page could not be loaded: \(e)" }
        guard wv.url != nil else { return isWin12 ? "Windows 12 has not loaded yet." : "No page is open in the Browser yet." }
        guard let raw = await js(wv, Self.readJS, args: []) as? String, let data = raw.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            return "Page: \(wv.url?.absoluteString ?? "")\nTitle: \(wv.title ?? "")\n(The page text could not be read.)"
        }
        var text = obj["text"] as? String ?? ""
        if text.count > textLimit { text = String(text.prefix(textLimit)) + "\n…(cut; scroll or take a screenshot to see more)" }
        let links = obj["links"] as? String ?? ""
        let scrollY = obj["scrollY"] as? Double ?? 0, height = obj["height"] as? Double ?? 0, inner = obj["inner"] as? Double ?? 1
        let pos = height > inner + 2 ? " (showing \(Int(scrollY / max(1, height - inner) * 100))% down the page)" : ""
        var out = isWin12 ? "Windows 12 screen (version \(current?.shortSha ?? "?"))\(pos)\n\n--- TEXT ON SCREEN ---\n\(text)"
                          : "Page: \(obj["url"] as? String ?? "")\nTitle: \(obj["title"] as? String ?? "")\(pos)\n\n--- TEXT ---\n\(text)"
        if !links.isEmpty { out += "\n\n--- CLICKABLE (use page_click with the number) ---\n\(links)" }
        return out
    }

    private func screenshot(_ wv: WKWebView) async -> Data? {
        guard wv.url != nil else { return nil }
        let cfg = WKSnapshotConfiguration()
        cfg.afterScreenUpdates = true
        let img: UIImage? = await withCheckedContinuation { cont in
            wv.takeSnapshot(with: cfg) { image, _ in cont.resume(returning: image) }
        }
        guard var image = img else { return nil }
        let maxW: CGFloat = 1280
        if image.size.width > maxW {
            let scale = maxW / image.size.width
            let size = CGSize(width: maxW, height: image.size.height * scale)
            image = UIGraphicsImageRenderer(size: size).image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
        }
        return image.jpegData(compressionQuality: 0.7)
    }

    private static let readJS = """
    (function(){
      function vis(e){var r=e.getBoundingClientRect();if(r.width<=0||r.height<=0)return false;var s=getComputedStyle(e);return s.visibility!=='hidden'&&s.display!=='none';}
      var links=[];var as=document.querySelectorAll('a[href],button,input[type=submit],input[type=button],[role=button],[onclick],.app,.tile,.icon,.taskbar-item,.start-item,[data-app],[data-action],li[tabindex],div[tabindex]');
      for(var i=0;i<as.length&&links.length<150;i++){var a=as[i];if(!vis(a))continue;
        var t=(a.innerText||a.value||a.getAttribute('aria-label')||a.title||a.getAttribute('data-app')||a.getAttribute('data-action')||'').trim().replace(/\\s+/g,' ').slice(0,80);
        if(!t)continue;links.push((links.length+1)+'. '+t+(a.href&&a.tagName==='A'&&a.href.indexOf('javascript:')!==0?' -> '+a.href:''));a.setAttribute('data-claude-n',links.length);}
      var txt=document.body?document.body.innerText:'';
      return JSON.stringify({title:document.title,url:location.href,text:txt,links:links.join('\\n'),scrollY:window.scrollY,height:document.body?document.body.scrollHeight:0,inner:window.innerHeight});
    })()
    """

    private static let clickJS = """
    (function(n,t){
      var el=null;
      if(n>0){el=document.querySelector('[data-claude-n="'+n+'"]');}
      if(!el&&t){t=t.toLowerCase();var all=document.querySelectorAll('a,button,input[type=submit],input[type=button],[role=button],summary,label,[onclick],.app,.tile,.icon,.taskbar-item,.start-item,[data-app],[data-action]');
        function txt(e){return ((e.innerText||e.value||e.getAttribute('aria-label')||e.title||e.getAttribute('data-app')||'')+'').trim().toLowerCase();}
        for(var i=0;i<all.length;i++){if(txt(all[i])===t){el=all[i];break;}}
        if(!el)for(var i=0;i<all.length;i++){if(txt(all[i]).indexOf(t)>=0){el=all[i];break;}}}
      if(!el)return 'notfound';
      try{el.scrollIntoView({block:'center'});}catch(e){}
      var r=el.getBoundingClientRect();var x=r.left+r.width/2,y=r.top+r.height/2;
      ['pointerdown','mousedown','pointerup','mouseup','click'].forEach(function(ev){try{el.dispatchEvent(new MouseEvent(ev,{bubbles:true,cancelable:true,clientX:x,clientY:y,view:window}));}catch(e){}});
      return 'ok:'+((el.innerText||el.value||el.getAttribute('aria-label')||'').trim().replace(/\\s+/g,' ').slice(0,60));
    })(__a[0],__a[1])
    """

    private static let typeJS = """
    (function(q,text,submit){
      var els=document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=checkbox]):not([type=radio]):not([type=file]),textarea,[contenteditable=true]');
      var el=null;q=(q||'').toLowerCase();
      if(q){for(var i=0;i<els.length;i++){var e=els[i];var s=((e.placeholder||'')+' '+(e.name||'')+' '+(e.id||'')+' '+(e.getAttribute('aria-label')||'')+' '+(e.type||'')).toLowerCase();
        var lab=e.id?document.querySelector('label[for="'+e.id+'"]'):null;if(lab)s+=' '+(lab.innerText||'').toLowerCase();
        if(s.indexOf(q)>=0){el=e;break;}}}
      if(!el){for(var i=0;i<els.length;i++){var r=els[i].getBoundingClientRect();if(r.width>0&&r.height>0){el=els[i];break;}}}
      if(!el)return 'notfound';
      el.focus();
      if(el.isContentEditable){el.innerText=text;}else{var d=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value');if(d&&d.set){d.set.call(el,text);}else{el.value=text;}}
      el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
      if(submit){var ke={key:'Enter',code:'Enter',keyCode:13,which:13,bubbles:true};
        el.dispatchEvent(new KeyboardEvent('keydown',ke));el.dispatchEvent(new KeyboardEvent('keypress',ke));el.dispatchEvent(new KeyboardEvent('keyup',ke));
        var f=el.form;if(f){if(f.requestSubmit){f.requestSubmit();}else{f.submit();}}}
      return 'ok';
    })(__a[0],__a[1],__a[2])
    """
}
