/* Oddly Right — an original "rare answer" trivia game for the Windows 12 simulation.
   Type an answer to a prompt like "Name a fruit": every right answer scores, and the rarer it is,
   the more it scores. Wrong answers don't end the prompt — keep trying until the clock runs out.
   - Modes: Daily (same 7 prompts for everyone on a date, numbered from launch day), Unlimited,
     Archive, Themed packs, Make your own (custom prompts + packs with share codes), My stats.
   - Answer engine: Wikidata SPARQL (entity search + class / taxonomy / occupation checks, sitelink
     counts), Datamuse word frequency and Wikipedia REST summaries. Every lookup is cached
     (memory + appData.oddlyright, bounded), at most 2 requests are in flight, each times out
     after 8 s, and every built-in prompt ships an offline answer list so the game never hangs.
   - Pretend purchase "Oddly Right Unlimited" ($2.99, via Pay.ensureCard + State.addTransaction);
     the entitlement is a non-refunded transaction, so a refund from the bank revokes it.
   Requests are plain GETs with no custom headers and no referrer; nothing personal is sent.
   Styles: css/oddlyright.css (every class prefixed or-). Icon: assets/oddlyright.svg / .png. */
(function () {
  "use strict";
  if (window.OddlyRight) return;

  // =====================================================================
  //  Utilities
  // =====================================================================
  const S = () => State.data;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const uid = () => Math.random().toString(36).slice(2, 10);
  const pad2 = (n) => String(n).padStart(2, "0");
  const now = () => { try { return window.State && State.now ? State.now() : new Date(); } catch (e) { return new Date(); } };
  const plural = (n, w, p) => n + " " + (n === 1 ? w : p || w + "s");
  function el(html) { const d = document.createElement("div"); d.innerHTML = String(html).trim(); return d.firstElementChild; }
  // Strip control / invisible characters from untrusted text and cap its length.
  const cleanText = (s, max) => String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, " ").replace(/\s+/g, " ").trim().slice(0, max || 80);

  // Normalise an answer for comparisons: case, accents, punctuation, a leading "the/a/an".
  function norm(s) {
    let t = String(s == null ? "" : s).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
    t = t.replace(/[‘’`´]/g, "'").replace(/&/g, " and ");
    try { t = t.replace(/[^\p{L}\p{N}'+# ]+/gu, " "); } catch (e) { t = t.replace(/[^a-z0-9'+# ]+/g, " "); }
    t = t.replace(/\s+/g, " ").trim().replace(/^(the|a|an) (?=\S)/, "");
    return t;
  }
  const keyOf = (s) => norm(s).replace(/['\s]/g, "");
  // Singular / plural variants of a normalised answer (the original first).
  function variants(n) {
    const out = [n];
    if (n.length > 3 && !/\d$/.test(n)) {
      if (/ies$/.test(n)) out.push(n.slice(0, -3) + "y");
      if (/(ss|x|z|ch|sh|o)es$/.test(n)) out.push(n.slice(0, -2));
      if (/[^su]s$/.test(n)) out.push(n.slice(0, -1));
    }
    return out.filter((v, i) => v && out.indexOf(v) === i);
  }
  // Bounded Levenshtein distance (returns max + 1 as soon as the distance exceeds max).
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = new Array(b.length + 1), cur = new Array(b.length + 1);
    for (let j = 0; j <= b.length; j++) prev[j] = j;
    for (let i = 1; i <= a.length; i++) {
      cur[0] = i; let rowMin = cur[0];
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < rowMin) rowMin = cur[j];
      }
      if (rowMin > max) return max + 1;
      const t = prev; prev = cur; cur = t;
    }
    return prev[b.length];
  }
  // Nice display form for a typed answer ("rambutan" -> "Rambutan").
  const titleCase = (s) => { s = cleanText(s, 60); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; };

  // Seeded random numbers (the Daily must be identical on every device for a given date).
  function hashStr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function mulberry32(a) { return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function shuffle(arr, rnd) { rnd = rnd || Math.random; for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; }

  // Dates (local, from the sim clock). A date key is "YYYY-MM-DD".
  const LAUNCH = "2026-11-27"; // Daily #1
  const dkOf = (d) => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  const todayKey = () => dkOf(now());
  const dkUTC = (k) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k || ""); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; };
  const addDays = (k, n) => { const t = new Date(dkUTC(k) + n * 864e5); return t.getUTCFullYear() + "-" + pad2(t.getUTCMonth() + 1) + "-" + pad2(t.getUTCDate()); };
  const dayNum = (k) => Math.round((dkUTC(k) - dkUTC(LAUNCH)) / 864e5) + 1;
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fmtDay = (k) => { const t = new Date(dkUTC(k)); return MONTHS[t.getUTCMonth()] + " " + t.getUTCDate() + ", " + t.getUTCFullYear(); };
  function untilMidnight() { const n = now(), m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1); return Math.max(0, m - n); }
  const fmtLeft = (ms) => { const m = Math.ceil(ms / 60000), h = Math.floor(m / 60); return h ? h + "h " + (m % 60) + "m" : m + "m"; };

  // =====================================================================
  //  Tiers (our own names and points)
  // =====================================================================
  const TIERS = {
    oddly: { name: "Unicorn", pts: 1000, lvl: 6, lines: ["Almost nobody says that. Legendary.", "A true unicorn of an answer.", "Right, and practically one of a kind."] },
    gem: { name: "Wild Card", pts: 750, lvl: 5, lines: ["Nobody saw that coming.", "Right, and wonderfully wild.", "A bold pick that pays off."] },
    path: { name: "Rare Find", pts: 500, lvl: 4, lines: ["Most people walk right past that one.", "A lovely find.", "Not many people go there."] },
    sharp: { name: "Sharp", pts: 300, lvl: 3, lines: ["A step away from the crowd.", "Good, and a little unusual.", "Not the first thing people say."] },
    fair: { name: "Solid", pts: 150, lvl: 2, lines: ["Solid and sensible.", "A respectable answer.", "Plenty of people think of that one."] },
    crowd: { name: "Crowd Pleaser", pts: 50, lvl: 1, lines: ["The crowd loves this one.", "Right, and so is half the room.", "Classic. Very classic."] },
    trap: { name: "Bandwagon", pts: 100, lvl: 0, lines: ["Clever, but everyone jumped on it.", "The famous surprise answer, so not a surprise.", "Sneaky pick, but the whole bandwagon knows it."] },
  };
  const TIER_ORDER = ["oddly", "gem", "path", "sharp", "fair", "crowd", "trap"];
  function tierFor(R) { return R >= 0.8 ? "oddly" : R >= 0.64 ? "gem" : R >= 0.48 ? "path" : R >= 0.33 ? "sharp" : R >= 0.18 ? "fair" : "crowd"; }
  // A few hand-written notes for famous "clever" answers.
  const TRAP_NOTES = {
    "fruit:tomato": "Botanically right, and the most popular gotcha there is.",
    "landlocked:liechtenstein": "Doubly landlocked and doubly popular.",
    "landlocked:luxembourg": "Everyone's favourite small-country flex.",
    "planet:pluto": "Demoted to dwarf planet, promoted to fan favourite.",
    "desert:antarctica": "The largest desert, and the best-known trick answer.",
    "capital:ouagadougou": "Fun to say, so lots of people say it.",
    "capital:canberra": "The classic not-Sydney answer.",
    "mammal:platypus": "Egg-laying and very well known for it.",
    "dinosaur:chicken": "Birds are dinosaurs. You knew it, and so did everyone else.",
    "constellation:ophiuchus": "The secret 13th zodiac sign is not so secret.",
    "font:comic sans": "Everyone's favourite font to name.",
    "bird:dodo": "Gone, but never forgotten. Clearly.",
    "currency:bitcoin": "Right, and very much in the news.",
  };

  // =====================================================================
  //  Built-in prompts
  //  [id, pack, prompt, noun, how to check online (Wikidata), common, uncommon, rare, traps]
  //  Online checks: isa = instance/subclass of a class (P31|P279 / P279*), inst = direct instance
  //  (P31), taxon = parent taxon chain (P171*), occ = occupation (P106/P279*), and = extra triple
  //  patterns, raw = custom triple patterns. Offline lists use "|" for alternative spellings.
  // =====================================================================
  const PACKS = [
    { id: "food", name: "Food & drink", ic: "food", hue: "#ff7a45" },
    { id: "world", name: "Around the world", ic: "globe", hue: "#1f8bff" },
    { id: "wild", name: "Wild places", ic: "mountain", hue: "#16a34a" },
    { id: "science", name: "Science", ic: "atom", hue: "#0ea5a4" },
    { id: "animals", name: "Animals", ic: "paw", hue: "#d97706" },
    { id: "games", name: "Sports & games", ic: "dice", hue: "#e5484d" },
    { id: "arts", name: "Arts & stories", ic: "palette", hue: "#c026d3" },
    { id: "tech", name: "Tech", ic: "chip", hue: "#4f46e5" },
    { id: "brands", name: "Brands", ic: "tag", hue: "#db2777" },
  ];
  const FREE_PACKS = 2; // the first two themed packs are free
  const IN_AF = "?item wdt:P30 wd:Q15 .", IN_AS = "?item wdt:P30 wd:Q48 .", IN_EU = "?item wdt:P17 ?cc . ?cc wdt:P30 wd:Q46 .";
  const COUNTRY = ["Q3624078", "Q6256"];
  const RAW = [
    // ---- Food & drink ----
    ["fruit", "food", "Name a fruit", "a fruit", { isa: ["Q3314483"] },
      "apple,banana,orange,grape,strawberry,mango,pineapple,watermelon,pear,peach,cherry,lemon,kiwi|kiwifruit|kiwi fruit,blueberry,raspberry,plum,lime,coconut,grapefruit,melon,apricot,cantaloupe,blackberry,pomegranate,nectarine,papaya,fig,tangerine,clementine,cranberry",
      "passion fruit|passionfruit,guava,lychee|litchi,persimmon,date,mandarin,honeydew,gooseberry,kumquat,star fruit|starfruit|carambola,quince,elderberry,mulberry,boysenberry,plantain,blackcurrant|redcurrant|currant,olive,jackfruit,tamarind,cherimoya|custard apple,physalis|cape gooseberry,loganberry,yuzu,lingonberry,huckleberry",
      "rambutan,mangosteen,salak|snake fruit,longan,feijoa,jabuticaba,soursop|guanabana,sapodilla,pawpaw,ackee,cloudberry,medlar,marula,bilberry,langsat,noni,santol,kiwano|horned melon,ugli fruit,pitanga|surinam cherry,cupuacu,miracle fruit,lucuma,bael,rose apple,chokeberry|aronia,serviceberry|saskatoon,sea buckthorn,akebi,jujube,loquat,acerola,calamansi,sugar apple,tamarillo,durian",
      "tomato,avocado,dragon fruit|pitaya|pitahaya"],
    ["vegetable", "food", "Name a vegetable", "a vegetable", { isa: ["Q11004"] },
      "carrot,potato,broccoli,lettuce,onion,cucumber,spinach,pea,corn|sweetcorn|maize,cabbage,celery,bell pepper|pepper,cauliflower,green bean|bean,garlic,pumpkin,zucchini|courgette,eggplant|aubergine,sweet potato,mushroom,asparagus,kale,radish,beetroot|beet",
      "brussels sprout,artichoke,leek,turnip,parsnip,squash,okra,swiss chard|chard,bok choy|pak choi,arugula|rocket,shallot,fennel,watercress,endive,rutabaga|swede,collard greens|collards,butternut squash,yam,jalapeno,chili pepper|chilli|chile,celeriac,daikon,cassava|manioc|yuca,taro,radicchio,napa cabbage",
      "salsify,jicama,chayote,jerusalem artichoke|sunchoke,burdock,lotus root,samphire,sorrel,mizuna,tatsoi,oca,ulluco,cardoon,fiddlehead,gai lan|kai lan,scorzonera,skirret,mashua,yacon,bitter melon|bitter gourd,malabar spinach,water spinach|kangkong,purslane,nopal|nopales,celtuce,winged bean,crosne",
      "kohlrabi,romanesco,rhubarb"],
    ["cheese", "food", "Name a cheese", "a cheese", { isa: ["Q10943"] },
      "cheddar,mozzarella,parmesan|parmigiano reggiano,brie,swiss|emmental|emmentaler,gouda,feta,camembert,blue cheese,cream cheese,ricotta,gruyere,provolone,monterey jack,colby,american cheese,cottage cheese,goat cheese|chevre",
      "manchego,roquefort,gorgonzola,stilton,edam,havarti,pecorino|pecorino romano,mascarpone,burrata,jarlsberg,paneer,queso fresco,munster,asiago,fontina,raclette,comte,wensleydale,red leicester,double gloucester,taleggio,halloumi",
      "epoisses,limburger,reblochon,tete de moine,livarot,morbier,cotija,oaxaca,bryndza,caciocavallo,scamorza,idiazabal,mimolette,vacherin,lancashire,cheshire,caerphilly,banon,brunost,leerdammer,tilsit,kashkaval,sulguni,cabrales,mahon,saint agur,port salut,valencay,pont l'eveque,langres,maroilles,ossau iraty,stracchino,castelmagno",
      "casu marzu,stinking bishop"],
    ["pasta", "food", "Name a type of pasta", "a type of pasta", { isa: ["Q178"] },
      "spaghetti,penne,macaroni,fettuccine,lasagna|lasagne,ravioli,linguine,rigatoni,fusilli,farfalle|bow tie,tortellini,angel hair|capellini,orzo,gnocchi,ziti,rotini,tagliatelle,shells|conchiglie",
      "pappardelle,cannelloni,manicotti,ditalini,vermicelli,gemelli,cavatappi,radiatori,campanelle,paccheri,tortelloni,agnolotti,mafaldine|mafalde,rotelle|wagon wheels,stelline,acini di pepe,tortiglioni,cavatelli,trofie",
      "casarecce,strozzapreti,garganelli,lumache,pici,malloreddus,corzetti,fregola,bigoli,busiate,calamarata,mezzelune,culurgiones,scialatielli,tajarin,testaroli,lorighittas,filei,maltagliati,anelli,creste di gallo,pastina,sagne,orecchiette di grano arso,gramigna,canestri,quadretti,cappelletti,sorpresine",
      "bucatini,orecchiette"],
    ["spice", "food", "Name a herb or spice", "a herb or spice", { isa: ["Q42527", "Q207123"] },
      "black pepper|pepper,cinnamon,basil,oregano,paprika,cumin,ginger,thyme,rosemary,parsley,nutmeg,turmeric,chili powder,cilantro|coriander,mint,dill,sage,bay leaf|bay laurel,vanilla,cayenne|cayenne pepper,garlic",
      "cardamom,clove|cloves,allspice,fennel seed|fennel,star anise,anise|aniseed,mustard seed|mustard,tarragon,chives,marjoram,curry powder,garam masala,lemongrass,fenugreek,caraway,sesame,juniper|juniper berry,saffron",
      "asafoetida,nigella,ajwain,grains of paradise,mace,galangal,long pepper,annatto,epazote,lovage,sassafras,file powder,mahlab,amchur,makrut lime leaf|kaffir lime leaf,savory,borage,chervil,hyssop,sichuan pepper,shiso|perilla,culantro,angelica,wasabi,horseradish,pink peppercorn,anardana,kokum,black cardamom,mastic",
      "sumac,za'atar|zaatar"],
    ["cocktail", "food", "Name a cocktail", "a cocktail", { isa: ["Q134768"] },
      "margarita,mojito,martini,cosmopolitan,old fashioned,pina colada,daiquiri,manhattan,bloody mary,long island iced tea,mai tai,whiskey sour,gin and tonic,moscow mule,mimosa,tequila sunrise,sex on the beach,screwdriver,white russian",
      "aperol spritz|spritz,caipirinha,sidecar,mint julep,tom collins,paloma,sazerac,gimlet,french 75,bellini,dark n stormy|dark and stormy,cuba libre,kir royale,hurricane,black russian,singapore sling,zombie,pisco sour,grasshopper",
      "aviation,last word,corpse reviver,vieux carre,boulevardier,bee's knees,hanky panky,clover club,ramos gin fizz,jungle bird,penicillin,paper plane,brandy alexander,rob roy,rusty nail,sherry cobbler,painkiller,americano,gibson,vesper,bramble,southside,death in the afternoon,toronto,monkey gland,mary pickford,jack rose,bijou,martinez,hemingway daiquiri,el presidente,mojito criollo",
      "negroni,espresso martini"],
    ["dessert", "food", "Name a dessert", "a dessert", { isa: ["Q182940", "Q13276"] },
      "cake,ice cream,brownie,cookie,pie,cheesecake,cupcake,pudding,tiramisu,apple pie,chocolate cake,donut|doughnut,muffin,creme brulee,mousse|chocolate mousse,sundae,banana split,jello|jelly",
      "baklava,cannoli,panna cotta,eclair,profiterole,macaron,souffle,flan,trifle,churros|churro,gelato,sorbet,key lime pie,cobbler,crumble,tarte tatin,strudel|apple strudel,black forest cake|black forest gateau,mochi,red velvet cake,lemon meringue pie,carrot cake,fudge,rice pudding",
      "kouign amann,sachertorte,gulab jamun,kheer,rasgulla,knafeh|kunafa,brigadeiro,alfajor,tres leches|tres leches cake,clafoutis,mille feuille|millefeuille,semifreddo,zabaglione,sfogliatella,galette des rois,eton mess,spotted dick,sticky toffee pudding,halo halo,bingsu,dango,daifuku,malva pudding,koeksister,pastel de nata,baba au rhum|rum baba,kulfi,basbousa,loukoumades,bebinca,kardinalschnitte,cendol,pastiera,ladyfinger",
      "pavlova,baked alaska"],
    ["bread", "food", "Name a type of bread", "a type of bread", { isa: ["Q7802"] },
      "white bread,baguette,sourdough,rye bread|rye,whole wheat|wholemeal,pita|pitta,naan,bagel,croissant,ciabatta,brioche,cornbread,focaccia,tortilla,english muffin,flatbread,garlic bread,banana bread",
      "challah,soda bread,chapati|roti,matzo|matzah,crumpet,pretzel,lavash,injera,paratha,panettone,stollen,bao|mantou,brown bread,multigrain,milk bread,damper,potato bread,sandwich bread,pain de mie,cottage loaf",
      "lefse,pane carasau,pain de campagne,fougasse,borodinsky bread|borodinsky,pan de muerto,pandesal|pan de sal,piadina,khachapuri,taboon,barbari,sangak,bammy,roti canai,appam,puri,bhatura,kulcha,simit,pogaca,kalach,korovai,zopf,bazlama,tunnbrod,rugbrod,limpa,anadama,sally lunn,bialy,pandoro,colomba,michetta,rosetta,teacake,bara brith,barmbrack",
      "pumpernickel"],
    ["sauce", "food", "Name a sauce", "a sauce", { isa: ["Q178359"] },
      "ketchup,mayonnaise|mayo,mustard,barbecue sauce|bbq sauce,soy sauce,hot sauce,ranch|ranch dressing,gravy,salsa,pesto,alfredo|alfredo sauce,marinara,tomato sauce,hollandaise,tartar sauce,sriracha,teriyaki,worcestershire sauce",
      "bechamel,aioli,tzatziki,hoisin,tahini,guacamole,sweet and sour sauce,oyster sauce,fish sauce,buffalo sauce,bearnaise,veloute,mole,gochujang,tabasco,horseradish sauce,mint sauce,cranberry sauce,curry sauce,harissa,sweet chili sauce",
      "romesco,gribiche,ravigote,beurre blanc,espagnole,sauce robert,nuoc cham,ponzu,xo sauce,mojo,sofrito,salsa verde,remoulade,chermoula,zhoug|zhug|skhug,ajvar,mornay,soubise,bordelaise,piri piri|peri peri,agrodolce,pistou,toum,muhammara,skordalia,salmoriglio,mignonette,cumberland sauce,brown sauce|hp sauce,nam jim,sambal,chimol",
      "chimichurri"],
    // ---- Around the world ----
    ["africa", "world", "Name a country in Africa", "a country in Africa", { inst: COUNTRY, and: IN_AF },
      "egypt,nigeria,south africa,kenya,morocco,ethiopia,ghana,algeria,tanzania,madagascar",
      "uganda,somalia,sudan,libya,tunisia,senegal,zimbabwe,zambia,angola,cameroon,ivory coast|cote d'ivoire,rwanda,mozambique,namibia,botswana,mali,niger,chad,republic of the congo|congo|congo brazzaville,democratic republic of the congo|dr congo|drc|congo kinshasa,south sudan,malawi,sierra leone,liberia",
      "eswatini|swaziland,lesotho,benin,togo,gabon,equatorial guinea,eritrea,mauritania,guinea,guinea bissau,gambia|the gambia,cape verde|cabo verde,sao tome and principe,comoros,seychelles,mauritius,burundi,central african republic",
      "djibouti,burkina faso"],
    ["asia", "world", "Name a country in Asia", "a country in Asia", { inst: COUNTRY, and: IN_AS },
      "china,japan,india,south korea|korea,thailand,vietnam,indonesia,philippines,pakistan,russia,malaysia,singapore,saudi arabia,israel,turkey|turkiye,iran,iraq",
      "north korea,nepal,bangladesh,sri lanka,afghanistan,mongolia,cambodia,laos,myanmar|burma,taiwan,jordan,syria,lebanon,qatar,united arab emirates|uae,kuwait,oman,yemen,kazakhstan,uzbekistan,maldives",
      "timor leste|east timor,kyrgyzstan,tajikistan,turkmenistan,bahrain,armenia,azerbaijan,georgia,cyprus,palestine",
      "bhutan,brunei"],
    ["landlocked", "world", "Name a landlocked country", "a landlocked country", { isa: ["Q123480"] },
      "switzerland,austria,mongolia,nepal,bolivia,paraguay,afghanistan,czech republic|czechia,hungary,ethiopia,kazakhstan",
      "slovakia,serbia,belarus,uganda,rwanda,zambia,zimbabwe,botswana,mali,niger,chad,laos,uzbekistan,kyrgyzstan,tajikistan,turkmenistan,armenia,azerbaijan,moldova,north macedonia|macedonia,kosovo,burkina faso,burundi,malawi,central african republic,south sudan",
      "lesotho,eswatini|swaziland,bhutan,andorra,vatican city|vatican|holy see,san marino",
      "liechtenstein,luxembourg"],
    ["usstate", "world", "Name a US state", "a US state", { inst: ["Q35657"] },
      "california,texas,florida,new york,alaska,hawaii,ohio,washington,georgia,arizona,nevada,colorado,michigan,illinois,pennsylvania,oregon,utah,virginia,new jersey,massachusetts",
      "tennessee,kentucky,louisiana,alabama,mississippi,missouri,kansas,oklahoma,iowa,minnesota,wisconsin,indiana,north carolina,south carolina,maryland,connecticut,maine,new mexico,idaho,montana,nebraska,arkansas",
      "north dakota,south dakota,vermont,new hampshire,rhode island,west virginia",
      "wyoming,delaware"],
    ["eucity", "world", "Name a city in Europe", "a city in Europe", { isa: ["Q515"], and: IN_EU },
      "paris,london,rome,berlin,madrid,barcelona,amsterdam,vienna,prague,athens,lisbon,dublin,venice,milan,brussels,munich,moscow,stockholm,copenhagen,florence,budapest",
      "edinburgh,manchester,hamburg,frankfurt,zurich,geneva,oslo,helsinki,warsaw,krakow,seville,valencia,porto,naples,lyon,marseille,nice,bruges,salzburg,istanbul,kyiv|kiev,saint petersburg|st petersburg,belgrade,bucharest,sofia,zagreb,dubrovnik,glasgow,liverpool,birmingham,cologne,rotterdam,antwerp,ljubljana,bratislava,riga,vilnius",
      "tartu,ghent,utrecht,bergen,tampere,gdansk,wroclaw,poznan,brno,graz,innsbruck,bologna,turin,genoa,palermo,bilbao,granada,malaga,coimbra,bordeaux,toulouse,strasbourg,leipzig,dresden,lviv,odesa|odessa,thessaloniki,plovdiv,cluj napoca,timisoara,split,novi sad,skopje,tirana,podgorica,sarajevo,chisinau,minsk,kaunas,aarhus,malmo,gothenburg,trondheim,cork,galway,aberdeen,cardiff,belfast,valletta",
      "reykjavik,tallinn"],
    ["capital", "world", "Name a capital city", "a capital city", { raw: "?cc wdt:P36 ?item . ?cc wdt:P31 wd:Q3624078 ." },
      "london,paris,tokyo,washington|washington dc|washington d c,beijing,rome,berlin,madrid,moscow,ottawa,mexico city,cairo,new delhi|delhi,athens,dublin,lisbon,seoul,bangkok,buenos aires,amsterdam,vienna,stockholm,oslo",
      "nairobi,lima,bogota,santiago,caracas,havana,kingston,wellington,jakarta,manila,hanoi,kuala lumpur,singapore,ankara,tehran,baghdad,riyadh,doha,abu dhabi,islamabad,kabul,kathmandu,dhaka,helsinki,copenhagen,warsaw,prague,budapest,bern,brussels,kyiv|kiev,reykjavik,brasilia,montevideo,quito,addis ababa,accra,abuja,pretoria,rabat,tunis,algiers,dakar",
      "ulaanbaatar|ulan bator,thimphu,bishkek,dushanbe,ashgabat,tashkent,astana,vientiane,naypyidaw,dili,bandar seri begawan,male,port moresby,honiara,funafuti,tarawa,majuro,palikir,ngerulmud,nuku'alofa,apia,suva,port vila,windhoek,gaborone,maseru,mbabane,lilongwe,antananarivo,moroni,asmara,mogadishu,juba,khartoum,n'djamena,niamey,bamako,nouakchott,conakry,bissau,freetown,monrovia,yamoussoukro,lome,porto novo,malabo,libreville,brazzaville,kinshasa,bangui,yaounde,kigali,gitega,dodoma,lusaka,harare,maputo,luanda,paramaribo,georgetown,asuncion,la paz,sucre,tegucigalpa,managua,san salvador,belmopan,castries,roseau,basseterre,vaduz,andorra la vella,valletta,tirana,skopje,podgorica,chisinau,minsk,vilnius,riga,tallinn,yerevan,baku,tbilisi",
      "ouagadougou,canberra"],
    ["currency", "world", "Name a currency", "a currency", { isa: ["Q8142"] },
      "dollar|us dollar,euro,pound|pound sterling|british pound,yen|japanese yen,peso,rupee|indian rupee,yuan|renminbi,franc|swiss franc,ruble|rouble,won,real|brazilian real",
      "krona,krone,zloty,forint,lira|turkish lira,shekel,rand,naira,dirham,riyal,dinar,baht,ringgit,rupiah,dong,kwacha,shilling,cedi,birr,lev,leu,hryvnia,tenge,som,lari,dram,manat,taka,kyat,kip,riel,rial,canadian dollar,australian dollar",
      "ngultrum,pula,loti,lilangeni,ouguiya,dalasi,leone,kwanza,metical,ariary,nakfa,gourde,balboa,colon,cordoba,lempira,quetzal,guarani,boliviano,sol,bolivar,florin,pa'anga,tala,vatu,kina,rufiyaa,afghani,somoni,tugrik|togrog,pataca,escudo,drachma,deutsche mark|mark,peseta,guilder,schilling,sestertius,denarius,ducat,thaler,groat,farthing",
      "bitcoin"],
    ["language", "world", "Name a language", "a language", { isa: ["Q34770"] },
      "english,spanish,french,german,chinese|mandarin|mandarin chinese,japanese,italian,portuguese,russian,arabic,hindi,korean",
      "dutch,swedish,norwegian,danish,finnish,polish,greek,turkish,hebrew,persian|farsi,urdu,bengali,punjabi,tamil,telugu,swahili,thai,vietnamese,indonesian,malay,tagalog|filipino,ukrainian,czech,hungarian,romanian,cantonese,latin,irish,welsh,icelandic,afrikaans,zulu,yoruba",
      "basque,navajo,quechua,guarani,maori,hawaiian,cherokee,inuktitut,sami,faroese,breton,cornish,manx,scottish gaelic,frisian,luxembourgish,romansh,ladino,yiddish,amharic,tigrinya,somali,hausa,igbo,xhosa,wolof,malagasy,tok pisin,samoan,tongan,fijian,khmer,lao,burmese,tibetan,mongolian,uyghur,kazakh,uzbek,georgian,armenian,albanian,maltese,estonian,latvian,lithuanian,sanskrit,ainu,sumerian,akkadian,coptic",
      "esperanto,klingon"],
    // ---- Wild places ----
    ["river", "wild", "Name a river", "a river", { isa: ["Q4022"] },
      "nile,amazon,mississippi,thames,danube,rhine,yangtze,ganges,seine,hudson,missouri,colorado,mekong,volga,congo,tigris,euphrates,jordan,rio grande,zambezi",
      "niger,indus,yellow river|huang he,ohio,columbia,st lawrence|saint lawrence,yukon,mackenzie,orinoco,parana,loire,rhone,elbe,oder,vistula,po,tiber,ebro,tagus,shannon,severn,murray,darling,limpopo,orange,brahmaputra,irrawaddy,ob,yenisei,lena,amur,dnieper,don,potomac,delaware,tennessee,snake",
      "vltava,douro,guadalquivir,garonne,dordogne,neckar,moselle,weser,drava,sava,tisza,prut,neman,daugava,narva,glomma,liffey,clyde,tay,spey,tyne,wye,mersey,shenandoah,allegheny,monongahela,susquehanna,chattahoochee,pecos,brazos,platte,okavango,ubangi,kasai,volta,salween,chao phraya,amu darya,syr darya,ural,kolyma,indigirka,madeira,xingu,tocantins,sao francisco,magdalena,waikato,clutha,sepik",
      ""],
    ["mountain", "wild", "Name a mountain", "a mountain", { isa: ["Q8502"] },
      "everest|mount everest,kilimanjaro|mount kilimanjaro,mont blanc,matterhorn,fuji|mount fuji,denali|mckinley,aconcagua,mount rushmore|rushmore,rainier|mount rainier,olympus|mount olympus,ben nevis,elbrus",
      "kangchenjunga,lhotse,makalu,cho oyu,annapurna,nanga parbat,eiger,jungfrau,kosciuszko,mount whitney|whitney,mount shasta|shasta,mount hood,mount st helens|st helens,snowdon,etna,vesuvius,mount kenya,aoraki|mount cook,mount logan,ararat|mount ararat,mount sinai,table mountain,zugspitze,triglav,vinson|mount vinson",
      "chimborazo,cotopaxi,huascaran,ojos del salado,illimani,kinabalu|mount kinabalu,puncak jaya|carstensz pyramid,rinjani,semeru,toubkal,damavand,ama dablam,shishapangma,gasherbrum,broad peak,dhaulagiri,manaslu,kailash|mount kailash,siula grande,fitz roy,cerro torre,mount erebus,mauna kea,pikes peak,mount washington,grand teton,half dome,scafell pike,carrauntoohil,galdhopiggen,kebnekaise,gerlachovsky stit,rysy,moldoveanu,mount elgon,ras dashen,mount cameroon,pico de orizaba,iztaccihuatl",
      "k2"],
    ["island", "wild", "Name an island", "an island", { isa: ["Q23442"] },
      "hawaii,bali,jamaica,ireland,iceland,madagascar,cuba,sicily,tasmania,manhattan,great britain|britain,puerto rico,crete,maui,ibiza,mallorca|majorca,santorini,bora bora,fiji",
      "borneo,sumatra,java,sri lanka,corsica,sardinia,cyprus,malta,capri,mykonos,rhodes,tenerife,gran canaria,lanzarote,barbados,trinidad,tobago,aruba,curacao,bermuda,isle of man,isle of wight,skye|isle of skye,anglesey,jersey,guernsey,long island,martha's vineyard,nantucket,kauai,oahu,phuket,zanzibar,mauritius,tahiti,vancouver island,newfoundland,hokkaido,honshu,kyushu,shikoku,okinawa,taiwan,hainan,luzon,mindanao,lombok,greenland",
      "lampedusa,spitsbergen,kerguelen,tristan da cunha,pitcairn,saint helena|st helena,ascension island,socotra,lord howe island,norfolk island,christmas island,rottnest island|rottnest,kangaroo island,k'gari|fraser island,stewart island,chiloe,ometepe,roatan,holbox,bonaire,saba,montserrat,nevis,barbuda,gozo,elba,ischia,procida,stromboli,pantelleria,hvar,korcula,krk,gotland,oland,bornholm,saaremaa,islay,iona,lundy,sark,alderney,heligoland,sylt,rugen,texel,sakhalin,wrangel island,baffin island,ellesmere island,devon island,prince edward island,cape breton island,anticosti,kodiak,molokai,lanai,niihau",
      "easter island|rapa nui"],
    ["desert", "wild", "Name a desert", "a desert", { isa: ["Q8514"] },
      "sahara,gobi,mojave,kalahari,atacama,arabian desert|arabian,sonoran,great victoria desert|great victoria,thar",
      "namib,chihuahuan,great basin,taklamakan,syrian desert,negev,sinai,karakum,kyzylkum,simpson desert,great sandy desert,gibson desert,patagonian desert|patagonia,rub' al khali|rub al khali|empty quarter,libyan desert,nubian desert,danakil,painted desert,black rock desert,arctic|arctic desert",
      "dasht e kavir,dasht e lut|lut desert,tanami,strzelecki,sturt stony desert,little sandy desert,tirari,ordos,badain jaran,tengger,kumtag,thal,cholistan,registan,ad dahna,nefud|an nafud,wahiba sands|sharqiya sands,tenere,bayuda,ogaden,chalbi,karoo,owyhee,red desert,alvord desert,yuma desert,colorado desert,sechura,la guajira,tatacoa,bardenas reales,tabernas,oleshky sands,accona",
      "antarctica|antarctic desert|antarctic"],
    ["volcano", "wild", "Name a volcano", "a volcano", { isa: ["Q8072"] },
      "vesuvius|mount vesuvius,etna|mount etna,mount st helens|st helens|mount saint helens,kilauea,mauna loa,fuji|mount fuji,krakatoa,pinatubo|mount pinatubo,yellowstone,stromboli,popocatepetl,mount pelee|pelee,tambora|mount tambora,hekla",
      "mauna kea,cotopaxi,chimborazo,kilimanjaro,mount rainier|rainier,mount hood,mount shasta,erebus|mount erebus,merapi,agung,bromo,taal,mayon,sakurajima,aso|mount aso,unzen,nyiragongo,ararat,teide,santorini|thera,villarrica,llaima,arenal,irazu,fuego|volcan de fuego,pacaya,paricutin,lassen|lassen peak,katla,grimsvotn,laki",
      "ojos del salado,llullaillaco,sabancaya,ubinas,el misti|misti,tungurahua,sangay,reventador,masaya,momotombo,san cristobal,santa ana,izalco,tacana,colima,nevado del ruiz,galeras,purace,novarupta,katmai,redoubt,augustine,pavlof,shishaldin,klyuchevskaya sopka|klyuchevskoy,bezymianny,tolbachik,karymsky,sheveluch,nyamuragira,ol doinyo lengai,erta ale,karthala,piton de la fournaise,ruapehu,ngauruhoe,tongariro,taranaki|egmont,whakaari|white island,rabaul,ulawun,kelud,sinabung,lokon,soputan,hunga tonga,surtsey,eldfell,askja,krafla,bardarbunga,campi flegrei,vulcano,nisyros,methana,kazbek,damavand,taftan",
      "eyjafjallajokull"],
    ["lake", "wild", "Name a lake", "a lake", { isa: ["Q23397"] },
      "lake superior|superior,lake michigan,lake huron|huron,lake erie|erie,lake ontario,lake tahoe|tahoe,loch ness,lake victoria,lake titicaca|titicaca,lake baikal|baikal,lake geneva|lac leman,great salt lake,lake como|como",
      "lake tanganyika|tanganyika,lake malawi|lake nyasa,lake chad,lake ladoga|ladoga,lake onega|onega,lake balaton|balaton,lake garda|garda,lake constance|bodensee,lake lucerne,lake zurich,lake bled|bled,lake placid,lake okeechobee|okeechobee,crater lake,lake champlain|champlain,lake winnipeg,great bear lake,great slave lake,lake louise,lake taupo|taupo,lake eyre|kati thanda,lake toba|toba,inle lake|lake inle,lake kivu|kivu,lake turkana|turkana,loch lomond,windermere|lake windermere,lake maggiore|maggiore,dead sea,caspian sea",
      "lake hillier,lake natron|natron,lake nicaragua,lake maracaibo|maracaibo,lake van,issyk kul|lake issyk kul,lake balkhash|balkhash,khovsgol|lake khovsgol,saimaa|lake saimaa,vanern|lake vanern,vattern|lake vattern,lough neagh,lake ohrid|ohrid,lake prespa|prespa,lake skadar|skadar,lake peipus|peipus,hallstatter see|lake hallstatt,konigssee,lake atitlan|atitlan,lake retba|retba,malaren|lake malaren,tonle sap,qinghai lake,lake biwa|biwa,manasarovar,lake argyle,lake wakatipu|wakatipu,lake pukaki|pukaki,lake tekapo|tekapo,mono lake,pyramid lake,lake powell,lake mead,flathead lake,lake pontchartrain,lake winnebago,lake of the woods,reindeer lake,lake athabasca,lake nipigon",
      "lake vostok|vostok"],
    ["waterfall", "wild", "Name a waterfall", "a waterfall", { isa: ["Q34038"] },
      "niagara falls|niagara,victoria falls,angel falls,iguazu falls|iguazu|iguacu falls,yosemite falls,multnomah falls,horseshoe falls",
      "gullfoss,skogafoss,seljalandsfoss,dettifoss,kaieteur falls|kaieteur,sutherland falls,tugela falls,havasu falls,bridalveil fall,rhine falls,reichenbach falls,plitvice falls,krimml waterfalls,trummelbach falls,gocta falls,yumbilla falls,jog falls,dudhsagar falls,kegon falls,nachi falls,huangguoshu waterfall,detian falls|ban gioc falls,blue nile falls,murchison falls,shoshone falls,snoqualmie falls,burney falls,akaka falls",
      "vinnufossen,mongefossen,tyssestrengene,olo'upena falls,pu'uka'oku falls,james bruce falls,browne falls,three sisters falls,cuquenan falls,catarata gocta,ruacana falls,epupa falls,mutarazi falls,wallaman falls,jim jim falls,twin falls,ebor falls,hogenakkal falls,athirappilly falls,khone phapheng falls,kuang si falls,erawan falls,ditch plains falls,salto grande,salto del laja,cascata delle marmore,kravice,svartifoss,hraunfossar,godafoss,aldeyjarfoss,haifoss,glymur,langfoss,vøringsfossen|voringsfossen,latefossen,steinsdalsfossen,mardalsfossen",
      ""],
    // ---- Science ----
    ["element", "science", "Name a chemical element", "a chemical element", { isa: ["Q11344"] },
      "hydrogen,helium,oxygen,carbon,nitrogen,gold,silver,iron,copper,sodium,calcium,neon,lead,uranium,aluminium|aluminum,zinc,chlorine,potassium,magnesium,sulfur|sulphur,mercury,platinum,titanium,lithium",
      "argon,krypton,xenon,radon,fluorine,iodine,bromine,phosphorus,silicon,boron,beryllium,nickel,cobalt,chromium,manganese,tin,tungsten,plutonium,radium,arsenic,barium,caesium|cesium,strontium,bismuth,antimony,cadmium,palladium,vanadium,selenium,gallium,germanium,zirconium,molybdenum,francium,polonium,iridium,osmium,tellurium,indium,thorium",
      "scandium,rubidium,yttrium,niobium,technetium,ruthenium,rhodium,lanthanum,cerium,praseodymium,neodymium,promethium,samarium,europium,gadolinium,terbium,dysprosium,holmium,erbium,thulium,ytterbium,lutetium,hafnium,tantalum,rhenium,thallium,astatine,actinium,protactinium,neptunium,americium,curium,berkelium,californium,fermium,mendelevium,nobelium,lawrencium,rutherfordium,dubnium,seaborgium,bohrium,hassium,meitnerium,darmstadtium,roentgenium,copernicium,nihonium,flerovium,moscovium,livermorium,tennessine",
      "oganesson,einsteinium"],
    ["planet", "science", "Name a planet or moon", "a planet or moon", { isa: ["Q634", "Q2537", "Q2199"] },
      "mercury,venus,earth,mars,jupiter,saturn,uranus,neptune,moon|the moon|luna",
      "titan,europa,ganymede,io,callisto,phobos,deimos,enceladus,triton,charon,ceres,eris",
      "mimas,tethys,dione,rhea,iapetus,hyperion,phoebe,miranda,ariel,umbriel,titania,oberon,nereid,proteus,amalthea,himalia,haumea,makemake,sedna,quaoar,orcus,gonggong,nix,hydra,kerberos,styx,puck,pan,atlas,prometheus,pandora,janus,epimetheus,thebe,metis,adrastea,dysnomia,namaka,weywot,vanth,larissa,galatea,despina,thalassa,naiad,halimede,sao,psamathe,neso,cordelia,ophelia,bianca,cressida,desdemona,juliet,portia,rosalind,belinda,perdita,mab,cupid,caliban,sycorax,prospero,setebos,stephano,trinculo",
      "pluto"],
    ["constellation", "science", "Name a constellation", "a constellation", { inst: ["Q8928"] },
      "orion,ursa major,ursa minor,cassiopeia,leo,scorpius|scorpio,taurus,gemini,cancer,virgo,libra,sagittarius,capricornus|capricorn,aquarius,pisces,aries,cygnus,draco,pegasus,andromeda",
      "lyra,aquila,perseus,hercules,cepheus,bootes,corona borealis,canis major,canis minor,auriga,crux|southern cross,centaurus,carina,hydra,lepus,corvus,delphinus,sagitta,vulpecula,lupus,phoenix,pavo,grus",
      "camelopardalis,monoceros,lynx,leo minor,coma berenices,canes venatici,triangulum,lacerta,equuleus,scutum,serpens,corona australis,ara,norma,circinus,triangulum australe,apus,musca,chamaeleon,volans,pictor,dorado,reticulum,horologium,caelum,columba,puppis,pyxis,vela,antlia,sextans,crater,fornax,sculptor,microscopium,indus,telescopium,tucana,hydrus,octans,mensa,eridanus,cetus,piscis austrinus",
      "ophiuchus"],
    ["mineral", "science", "Name a mineral", "a mineral", { isa: ["Q7946"] },
      "quartz,diamond,calcite,feldspar,mica,talc,gypsum,graphite,pyrite|fool's gold,halite|rock salt,magnetite,hematite,fluorite",
      "olivine,garnet,topaz,corundum,beryl,tourmaline,malachite,azurite,galena,sphalerite,cinnabar,dolomite,apatite,orthoclase,plagioclase,hornblende,augite,serpentine,chlorite,kaolinite,barite,celestine,chalcopyrite,cassiterite,rutile,zircon,spinel,turquoise,opal",
      "benitoite,jadeite,nephrite,wulfenite,vanadinite,crocoite,realgar,orpiment,stibnite,bornite,chalcocite,covellite,cuprite,chrysocolla,dioptase,rhodochrosite,rhodonite,smithsonite,hemimorphite,scheelite,wolframite,molybdenite,arsenopyrite,marcasite,pentlandite,uraninite,autunite,torbernite,carnotite,monazite,xenotime,columbite,tantalite,pollucite,spodumene,lepidolite,petalite,kyanite,sillimanite,andalusite,staurolite,cordierite,epidote,vesuvianite,prehnite,stilbite,natrolite,analcime,sodalite,nepheline,leucite,cryolite,borax,colemanite,ulexite,kernite,anhydrite,aragonite,siderite,ankerite,magnesite,witherite,strontianite",
      "painite"],
    ["gemstone", "science", "Name a gemstone", "a gemstone", { isa: ["Q83437"] },
      "diamond,ruby,emerald,sapphire,amethyst,pearl,opal,topaz,jade,garnet,turquoise,aquamarine",
      "peridot,citrine,onyx,jasper,agate,moonstone,tourmaline,lapis lazuli,amber,coral,zircon,spinel,morganite,beryl,obsidian,bloodstone,malachite,rose quartz,tiger's eye|tigers eye|tiger eye,carnelian,chalcedony",
      "benitoite,painite,taaffeite,grandidierite,musgravite,jeremejevite,red beryl|bixbite,poudretteite,serendibite,demantoid,tsavorite,spessartine,rhodolite,kunzite,hiddenite,iolite,sphene|titanite,andalusite,chrysoberyl,padparadscha,paraiba tourmaline,larimar,sugilite,charoite,labradorite,sunstone,ammolite,chrysoprase,prehnite,fluorite,apatite,kyanite,euclase,phenakite,hauyne,sodalite,jet,moldavite,rhodochrosite",
      "tanzanite,alexandrite"],
    ["bone", "science", "Name a bone in the human body", "a bone", { isa: ["Q265868"] },
      "femur,skull|cranium,rib,vertebra|spine|backbone,tibia,fibula,humerus,radius,ulna,pelvis|hip bone,mandible|jaw|jawbone,clavicle|collarbone,patella|kneecap,scapula|shoulder blade,sternum|breastbone",
      "coccyx|tailbone,sacrum,maxilla,phalanx|phalanges,metacarpal,metatarsal,carpal,tarsal,calcaneus|heel bone,talus,ilium,ischium,pubis,atlas,axis,incus|anvil,malleus|hammer",
      "sphenoid|sphenoid bone,ethmoid|ethmoid bone,vomer,lacrimal bone|lacrimal,zygomatic bone|cheekbone|zygomatic,palatine bone,temporal bone,occipital bone,parietal bone,frontal bone,nasal bone,inferior nasal concha,scaphoid,lunate,triquetrum,pisiform,trapezium,trapezoid,capitate,hamate,cuboid,navicular,cuneiform,sesamoid,manubrium,xiphoid process",
      "hyoid|hyoid bone,stapes|stirrup"],
    ["dinosaur", "science", "Name a dinosaur", "a dinosaur", { taxon: ["Q430"] },
      "tyrannosaurus|t rex|tyrannosaurus rex,triceratops,stegosaurus,velociraptor,brachiosaurus,diplodocus,spinosaurus,ankylosaurus,brontosaurus,allosaurus,iguanodon,parasaurolophus,apatosaurus",
      "pachycephalosaurus,carnotaurus,dilophosaurus,gallimimus,compsognathus,deinonychus,giganotosaurus,baryonyx,archaeopteryx,oviraptor,protoceratops,maiasaura,hadrosaurus,edmontosaurus,argentinosaurus,therizinosaurus,microraptor,troodon,utahraptor,corythosaurus,styracosaurus,plateosaurus,coelophysis,herrerasaurus,eoraptor,megalosaurus,ceratosaurus,kentrosaurus",
      "amargasaurus,nigersaurus,pachyrhinosaurus,mamenchisaurus,dracorex,stygimoloch,sinosauropteryx,yutyrannus,mapusaurus,tarbosaurus,albertosaurus,daspletosaurus,gorgosaurus,nasutoceratops,kosmoceratops,einiosaurus,centrosaurus,chasmosaurus,torosaurus,psittacosaurus,lambeosaurus,saurolophus,shantungosaurus,ouranosaurus,muttaburrasaurus,minmi,australovenator,majungasaurus,abelisaurus,masiakasaurus,irritator,suchomimus,concavenator,deinocheirus,mononykus,shuvuuia,halszkaraptor,balaur,anchiornis,epidexipteryx,scipionyx,camarasaurus,supersaurus,sauroposeidon,patagotitan,dreadnoughtus,saltasaurus,rapetosaurus,europasaurus,magyarosaurus,gastonia,sauropelta,edmontonia,euoplocephalus,borealopelta,scelidosaurus,heterodontosaurus,kulindadromeus",
      "chicken|hen,pigeon"],
    // ---- Animals ----
    ["mammal", "animals", "Name a mammal", "a mammal", { taxon: ["Q7377"] },
      "dog,cat,lion,tiger,elephant,horse,cow,human,monkey,bear,dolphin,mouse,rabbit,pig,sheep,goat,giraffe,zebra,wolf,fox,deer,kangaroo,gorilla,chimpanzee,rat,squirrel,hippopotamus|hippo,rhinoceros|rhino,panda|giant panda,koala,cheetah,leopard,camel",
      "otter,beaver,raccoon,skunk,hedgehog,mole,sloth,armadillo,anteater,porcupine,moose,elk,bison|buffalo,yak,llama,alpaca,walrus,seal,sea lion,manatee,wombat,lemur,orangutan,baboon,meerkat,hyena,badger,ferret,weasel,chipmunk,hamster,gerbil,guinea pig,lynx,jaguar,puma|cougar|mountain lion,orca|killer whale,narwhal",
      "pangolin,aardvark,okapi,tapir,echidna,numbat,quokka,quoll,tarsier,aye aye,binturong,fossa,saiga,gerenuk,dik dik,klipspringer,bongo,kudu,sitatunga,takin,markhor,ibex,chamois,pika,hyrax,solenodon,tenrec,colugo,kinkajou,coati,olingo,cuscus,bilby,bandicoot,wallaby,pademelon,potoroo,dugong,vaquita,beluga,babirusa,warthog,peccary,capybara,agouti,paca,viscacha,chinchilla,degu,mara,jerboa,springhare,galago|bushbaby,loris,potto,gibbon,siamang,mandrill,gelada,proboscis monkey,uakari,marmoset,tamarin,caracal,serval,ocelot,margay,oncilla,fennec|fennec fox,dhole,maned wolf,bush dog,raccoon dog,zorilla,honey badger|ratel,wolverine,marten,mink,stoat|ermine,genet,civet,mongoose,aardwolf",
      "platypus,bat,whale"],
    ["bird", "animals", "Name a bird", "a bird", { taxon: ["Q5113"] },
      "eagle,robin,sparrow,pigeon,crow,parrot,penguin,owl,chicken,duck,swan,flamingo,hawk,blue jay|jay,cardinal,seagull|gull,peacock|peafowl,ostrich,turkey,hummingbird,woodpecker,goose,falcon,pelican,dove,canary,toucan,vulture,raven,emu",
      "puffin,heron,stork,crane,albatross,cormorant,kingfisher,magpie,starling,finch,wren,swallow,swift,nightingale,lark,warbler,thrush,blackbird,cuckoo,macaw,cockatoo,budgie|budgerigar,lovebird,condor,osprey,kestrel,buzzard,pheasant,quail,partridge,grouse,ibis,spoonbill,egret,sandpiper,plover,tern,loon,grebe,roadrunner,kookaburra,cassowary,rhea",
      "hoatzin,shoebill,kakapo,kea,takahe,weka,tui,lyrebird,bowerbird,frogmouth,potoo,oilbird,nightjar,hornbill,hoopoe,bee eater,trogon,quetzal,motmot,jacamar,puffbird,barbet,honeyguide,tinamou,screamer,seriema,sunbittern,kagu,trumpeter,limpkin,finfoot,jacana,sheathbill,skua,auklet,murrelet,guillemot,razorbill,frigatebird,tropicbird,booby,gannet,anhinga,hamerkop,secretarybird,bateleur,harpy eagle,lammergeier|bearded vulture,caracara,dipper,wallcreeper,nuthatch,treecreeper,bulbul,pitta,manakin,cotinga,umbrellabird,antpitta,ovenbird,woodcreeper,tapaculo,shrike,vireo,oriole,drongo,fantail,bird of paradise,waxwing,pipit,wagtail,bunting,tanager,grosbeak,cowbird,grackle,meadowlark,bobolink",
      "dodo,kiwi"],
    ["dogbreed", "animals", "Name a dog breed", "a dog breed", { inst: ["Q39367"] },
      "labrador retriever|labrador|lab,german shepherd,golden retriever,bulldog,poodle,beagle,rottweiler,dachshund,chihuahua,pug,boxer,siberian husky|husky,great dane,yorkshire terrier|yorkie,shih tzu,dobermann|doberman,border collie,pembroke welsh corgi|corgi,pomeranian,french bulldog,cocker spaniel,dalmatian,pit bull|american pit bull terrier,maltese,chow chow",
      "bernese mountain dog,st bernard|saint bernard,australian shepherd,shiba inu,akita,samoyed,alaskan malamute|malamute,newfoundland,basset hound,bloodhound,greyhound,whippet,weimaraner,vizsla,boston terrier,bichon frise,cavalier king charles spaniel,jack russell terrier,schnauzer,shar pei,mastiff,great pyrenees,rough collie|collie,afghan hound,irish setter,springer spaniel,papillon,pekingese,lhasa apso,havanese,bull terrier,scottish terrier,west highland white terrier|westie,basenji,rhodesian ridgeback",
      "puli,bergamasco,lagotto romagnolo,azawakh,sloughi,saluki,borzoi,otterhound,norwegian lundehund,catahoula leopard dog,leonberger,tibetan mastiff,kuvasz,kooikerhondje,schipperke,affenpinscher,brussels griffon,chinese crested,peruvian inca orchid,thai ridgeback,kai ken,kishu,shikoku,jindo,pumi,mudi,bedlington terrier,dandie dinmont terrier,sealyham terrier,skye terrier,cesky terrier,glen of imaal terrier,lakeland terrier,norwich terrier,norfolk terrier,cairn terrier,manchester terrier,plott hound,redbone coonhound,bluetick coonhound,harrier,foxhound,pharaoh hound,ibizan hound,cirneco dell'etna,spinone italiano,bracco italiano,neapolitan mastiff,cane corso,dogo argentino,fila brasileiro,boerboel,anatolian shepherd,kangal,beauceron,briard,bouvier des flandres,lowchen,coton de tulear,bolognese,finnish spitz,finnish lapphund,swedish vallhund,icelandic sheepdog,norwegian elkhound,karelian bear dog,hovawart,eurasier,keeshond,spanish water dog,portuguese water dog,barbet,stabyhoun,nova scotia duck tolling retriever|toller,chesapeake bay retriever,curly coated retriever,flat coated retriever,clumber spaniel,sussex spaniel,field spaniel,boykin spaniel",
      "xoloitzcuintle|xoloitzcuintli|xolo|mexican hairless dog,komondor"],
    ["catbreed", "animals", "Name a cat breed", "a cat breed", { inst: ["Q43577"] },
      "siamese,persian,maine coon,bengal,ragdoll,british shorthair,scottish fold,russian blue,abyssinian",
      "birman,burmese,himalayan,exotic shorthair,norwegian forest cat,siberian,devon rex,cornish rex,american shorthair,oriental shorthair,tonkinese,savannah,manx,ragamuffin,turkish angora,turkish van,egyptian mau,balinese,somali,chartreux,bombay,japanese bobtail,selkirk rex",
      "sokoke,korat,singapura,laperm,havana brown,nebelung,pixie bob,ocicat,toyger,chausie,lykoi,peterbald,donskoy,ukrainian levkoy,kurilian bobtail,american curl,american wirehair,burmilla,australian mist,cymric,khao manee,snowshoe,serengeti,aegean,arabian mau,european shorthair,colorpoint shorthair,minskin,ojos azules,sam sawet,suphalak,york chocolate",
      "sphynx,munchkin"],
    ["insect", "animals", "Name an insect", "an insect", { taxon: ["Q1390"] },
      "ant,bee|honeybee|honey bee,butterfly,fly|housefly,mosquito,beetle,ladybug|ladybird,grasshopper,cricket,dragonfly,cockroach,moth,wasp,termite,firefly,flea,hornet,praying mantis|mantis,aphid,louse|lice,bumblebee",
      "cicada,earwig,silverfish,weevil,katydid,locust,damselfly,mayfly,lacewing,scarab,dung beetle,stag beetle,june bug,gnat,midge,horsefly,botfly,tsetse fly,sawfly,leafhopper,stink bug,water strider,bed bug,thrips,cochineal,monarch butterfly,swallowtail,luna moth,atlas moth,silkworm|silk moth",
      "scorpionfly,snakefly,alderfly,dobsonfly,caddisfly,stonefly,webspinner,antlion,owlfly,booklouse,bristletail,jewel beetle,goliath beetle,hercules beetle,titan beetle,bombardier beetle,rove beetle,click beetle,tiger beetle,diving beetle,whirligig beetle,assassin bug,giant water bug,backswimmer,water boatman,treehopper,froghopper|spittlebug,lanternfly,scale insect,mealybug,whitefly,psyllid,weta,mole cricket,cave cricket,jerusalem cricket,orchid mantis,leaf insect,tarantula hawk,velvet ant,fig wasp,gall wasp,ichneumon wasp,cuckoo wasp,mud dauber,potter wasp,robber fly,bee fly,hoverfly,crane fly,sand fly,black fly,deer fly,flesh fly,blowfly,fruit fly|drosophila",
      "stick insect"],
    ["reptile", "animals", "Name a reptile", "a reptile", { taxon: ["Q10811"] },
      "snake,lizard,turtle,crocodile,alligator,tortoise,gecko,iguana,chameleon,komodo dragon,python,cobra,rattlesnake,boa|boa constrictor,anaconda",
      "monitor lizard,gila monster,skink,viper,adder,black mamba|mamba,king cobra,garter snake,sea turtle,leatherback,box turtle,snapping turtle,caiman,gharial,bearded dragon,frilled lizard,horned lizard,anole,basilisk,slow worm,taipan,copperhead,cottonmouth|water moccasin,coral snake,kingsnake,corn snake,milk snake,sidewinder",
      "worm lizard|amphisbaenian,thorny devil,shingleback,blue tongued skink,beaded lizard,marine iguana,tegu,uromastyx,flying dragon|draco,glass lizard,boomslang,gaboon viper,bushmaster,fer de lance,krait,sea snake,blind snake,sunbeam snake,tentacled snake,vine snake,mussurana,puff adder,saw scaled viper,matamata|mata mata,alligator snapping turtle,softshell turtle,pig nosed turtle,side necked turtle,gopher tortoise,radiated tortoise,galapagos tortoise,aldabra giant tortoise,star tortoise,hawksbill,loggerhead,olive ridley,green sea turtle,flatback",
      "tuatara"],
    ["fish", "animals", "Name a fish", "a fish", { taxon: ["Q127282", "Q25371"] },
      "salmon,tuna,shark,goldfish,trout,cod,catfish,clownfish,swordfish,bass,carp,eel,piranha,sardine,anchovy,mackerel,herring,halibut,tilapia,pufferfish|blowfish,stingray|ray,guppy,betta|siamese fighting fish,angelfish,barracuda",
      "marlin,sailfish,grouper,snapper,mahi mahi|dorado,haddock,pollock,flounder,sole,perch,pike,walleye,sturgeon,koi,zebrafish,neon tetra|tetra,molly,platy,discus,oscar,swordtail,minnow,mullet,monkfish,anglerfish,lionfish,pipefish,wrasse,parrotfish,surgeonfish|tang,triggerfish,moray eel|moray,hammerhead shark,great white shark,whale shark,manta ray,skate,hagfish,lamprey",
      "oarfish,coelacanth,lungfish,arapaima,arowana,bichir,gar,bowfin,paddlefish,ocean sunfish|sunfish|mola,opah,hatchetfish,viperfish,dragonfish,lanternfish,barreleye,blobfish,frogfish,stonefish,scorpionfish,sculpin,lumpfish,wolffish,ratfish|chimaera,sawfish,guitarfish,wobbegong,goblin shark,frilled shark,megamouth shark,cookiecutter shark,greenland shark,sixgill shark,mudskipper,archerfish,four eyed fish,killifish,gourami,snakehead,tilefish,sheepshead,cobia,wahoo,bonito,escolar,orange roughy,john dory,burbot,tench,rudd,roach,bream,chub,dace,barbel,gudgeon,loach,zander,grayling,char,smelt,capelin,icefish,toothfish,plaice,turbot,brill,gurnard",
      "seahorse"],
    // ---- Sports & games ----
    ["sport", "games", "Name a sport", "a sport", { isa: ["Q349", "Q31629"] },
      "soccer|football|association football,basketball,baseball,tennis,golf,swimming,volleyball,ice hockey|hockey,rugby,cricket,boxing,american football,badminton,table tennis|ping pong,running,cycling,skiing,wrestling,gymnastics,surfing,skateboarding,snowboarding,athletics|track and field,softball,lacrosse",
      "fencing,archery,rowing,sailing,bobsleigh|bobsled,luge,skeleton,judo,taekwondo,karate,handball,water polo,polo,squash,racquetball,pickleball,bowling,darts,snooker,billiards|pool,triathlon,decathlon,marathon,figure skating,speed skating,biathlon,equestrian|horse riding,diving,climbing|rock climbing,canoeing,kayaking,field hockey,netball,ultimate|ultimate frisbee,dodgeball,kickboxing,mixed martial arts|mma",
      "sepak takraw,hurling,camogie,gaelic football,kabaddi,korfball,bandy,floorball,shinty,jai alai|basque pelota,bossaball,underwater hockey,roller derby,buzkashi,kho kho,teqball,padel,footvolley,fistball,tchoukball,sambo,pankration,glima,schwingen,sumo,kendo,kyudo,finswimming,orienteering,cyclo cross,bmx,motocross,speedway,ski jumping,nordic combined,ice climbing,bocce,petanque|boules,croquet,lawn bowls,skittles,cornhole,horseshoes,disc golf,footgolf,rugby league,australian rules football|aussie rules",
      "curling,quidditch|quadball,chess boxing"],
    ["boardgame", "games", "Name a board game", "a board game", { isa: ["Q131436"] },
      "chess,monopoly,scrabble,checkers|draughts,backgammon,clue|cluedo,risk,candy land,snakes and ladders|chutes and ladders,trivial pursuit,sorry,battleship,catan|settlers of catan,ludo,connect four,operation,the game of life|game of life,guess who,pictionary,mouse trap,stratego,othello|reversi",
      "ticket to ride,carcassonne,pandemic,azul,splendor,wingspan,7 wonders,agricola,puerto rico,power grid,terraforming mars,gloomhaven,twilight imperium,axis and allies,diplomacy,mastermind,parcheesi|pachisi,mancala,chinese checkers,nine men's morris,shogi,xiangqi|chinese chess,cranium,balderdash,boggle,upwords,blokus,rummikub,qwirkle,sequence,labyrinth,hive,santorini,king of tokyo,betrayal at house on the hill,arkham horror,small world,dixit,cosmic encounter",
      "hnefatafl|tafl,royal game of ur|game of ur,mehen,patolli,fanorona,alquerque,konane,hex,havannah,tak,onitama,tzolk'in,caylus,brass,through the ages,mage knight,spirit island,root,scythe,everdell,viticulture,le havre,orleans,concordia,tigris and euphrates,el grande,modern art,acquire,crokinole,carrom,pente,gomoku,renju,abalone,quoridor,kingdomino,patchwork,jaipur,kemet,inis,cyclades,eclipse,twilight struggle,war of the ring,castles of burgundy,troyes,keyflower,gaia project,great western trail,food chain magnate,age of steam",
      "go,senet"],
    ["cardgame", "games", "Name a card game", "a card game", { isa: ["Q142714"] },
      "poker,blackjack,solitaire,uno,go fish,war,crazy eights,rummy,gin rummy,hearts,spades,bridge|contract bridge,old maid,snap,slapjack,euchre,canasta,cribbage,president,speed|spit",
      "baccarat,pinochle,whist,bezique,piquet,skat,durak,briscola,scopa,tarot|tarock,belote,sheepshead,pitch,oh hell,spoons,egyptian ratscrew|egyptian rat screw,nertz,kings in the corner,cheat|i doubt it,texas hold'em|texas holdem,omaha,seven card stud,pai gow,faro,cassino,klaberjass,mus,truco,schnapsen,jass",
      "tichu,hanafuda,koi koi,karuta,big two,dou dizhu,guan dan,tien len,tongits,sueca,bisca,preference,kalooki,contract rummy,phase 10,rook,skip bo,lost cities,sushi go,exploding kittens,love letter,the mind,hanabi,coup,sixty six,ombre,quadrille,napoleon,five hundred,tressette,sette e mezzo,cuarenta,chinchon,brisca,conquian,ronda,hokm,ganjifa,go stop",
      "mao"],
    ["martialart", "games", "Name a martial art", "a martial art", { isa: ["Q11417"] },
      "karate,kung fu,judo,taekwondo,jujutsu|jiu jitsu|jujitsu|brazilian jiu jitsu|bjj,boxing,kickboxing,muay thai,aikido,wrestling,krav maga,mixed martial arts|mma,tai chi",
      "kendo,wing chun,hapkido,sambo,savate,silat|pencak silat,eskrima|arnis|kali,jeet kune do,systema,hwa rang do,kyokushin,shotokan,sumo,kyudo,iaido,ninjutsu,wushu,sanda|sanshou,bartitsu,glima,pankration,lethwei",
      "bokator|kun lokota,kalaripayattu,silambam,gatka,pehlwani|kushti,bajiquan,baguazhang,xingyiquan,hung gar,choy li fut,shorinji kempo,kudo,shootfighting,yaw yan,sikaran,dumog,bataireacht,singlestick,defendu,la canne,dambe,laamb,tahtib,pahlevani|zurkhaneh,chidaoba,okichitaw,jogo do pau,luta livre,vale tudo,gouren,schwingen,ssireum,kurash,bokh,yagli gures|oil wrestling",
      "capoeira"],
    ["videogame", "games", "Name a video game", "a video game", { inst: ["Q7889"] },
      "minecraft,fortnite,tetris,super mario bros|super mario,pac man|pacman,the legend of zelda|zelda,pokemon,call of duty,grand theft auto|gta,roblox,among us,animal crossing,the sims|sims,halo,mario kart,street fighter,sonic the hedgehog|sonic,overwatch,league of legends,space invaders",
      "portal,half life,the witcher 3|the witcher,skyrim|the elder scrolls v skyrim,red dead redemption 2|red dead redemption,god of war,the last of us,elden ring,dark souls,stardew valley,undertale,celeste,hollow knight,hades,cuphead,bioshock,doom,final fantasy vii|final fantasy,metroid,kirby,donkey kong,galaga,frogger,asteroids,pong,myst,civilization,starcraft,world of warcraft,diablo,counter strike,rocket league,fall guys,splatoon,smash bros|super smash bros",
      "okami,outer wilds,disco elysium,return of the obra dinn,papers please,inside,limbo,braid,fez,journey,shadow of the colossus,ico,katamari damacy,psychonauts,grim fandango,the longest journey,planescape torment,system shock,deus ex,thief,earthbound,chrono trigger,mother 3,panzer dragoon saga,jet set radio,rez,tetris effect,baba is you,spelunky,into the breach,slay the spire,vampire survivors,a short hike,unpacking,tunic,inscryption,pentiment,citizen sleeper,signalis,hylics,lisa the painful,yume nikki,pathologic,the void,cave story,la mulana,noita,dwarf fortress,nethack,rogue,zork",
      "e t the extra terrestrial|et"],
    ["chessopening", "games", "Name a chess opening", "a chess opening", { isa: ["Q103632"] },
      "sicilian defence|sicilian defense|sicilian,queen's gambit,ruy lopez|spanish opening,italian game,french defence|french defense,caro kann defence|caro kann,king's gambit,london system,english opening",
      "king's indian defence|king's indian defense|king's indian,nimzo indian defence|nimzo indian,slav defence|slav defense|slav,grunfeld defence|grunfeld,dutch defence|dutch defense|dutch,scandinavian defence|scandinavian defense|scandinavian,pirc defence|pirc,alekhine's defence|alekhine defence,petrov's defence|petrov defence|russian game,scotch game,vienna game,four knights game,evans gambit,catalan opening|catalan,reti opening|reti,benoni defence|benoni,queen's indian defence|queen's indian,bird's opening|bird opening,danish gambit,budapest gambit",
      "grob's attack|grob attack|grob,sokolsky opening|polish opening,larsen's opening|larsen opening,nimzowitsch defence,owen's defence,elephant gambit,latvian gambit,englund gambit,albin countergambit,blackmar diemer gambit,stafford gambit,fried liver attack,traxler counterattack,halloween gambit,jerome gambit,orangutan,hippopotamus defence,borg defence,amar opening,clemenz opening,ware opening,durkin opening,saragossa opening,mieses opening,van 't kruijs opening,dunst opening,anderssen's opening,trompowsky attack|trompowsky,torre attack,colle system,stonewall attack,benko gambit,smith morra gambit,wing gambit,marshall attack,berlin defence|berlin defense,najdorf variation|najdorf,dragon variation|dragon,sveshnikov variation,taimanov variation,scheveningen variation",
      "bongcloud attack|bongcloud"],
    ["dance", "games", "Name a dance style", "a dance style", { isa: ["Q11639"] },
      "ballet,tango,salsa,waltz,hip hop|hip hop dance,tap dance|tap,swing,breakdance|breakdancing|breaking,jazz dance,contemporary dance|contemporary,ballroom,foxtrot,cha cha|cha cha cha,line dancing|line dance,square dance,belly dance,flamenco,samba,disco",
      "rumba,mambo,merengue,bachata,quickstep,paso doble,jive,lindy hop,charleston,polka,irish dance|irish dancing|step dance,morris dance,clogging,krumping|krump,popping,locking,voguing|vogue,twerking,hula,bharatanatyam,kathak,kizomba,zumba,cancan|can can,conga,limbo,moonwalk",
      "hopak|gopak,sirtaki,hora,kolo,csardas,mazurka,polonaise,allemande,gavotte,minuet,sarabande,galliard,pavane,bourree,gigue|jig,reel,hornpipe,strathspey,schuhplattler,landler,sardana,jota,fandango,sevillanas,zapateado,cumbia,joropo,marinera,cueca,forro,frevo,lambada,kuduro,coupe decale,gumboot dance,pantsula,adumu,odissi,kuchipudi,kathakali,manipuri,mohiniyattam,bhangra,garba,dandiya,lavani,ghoomar,butoh,bon odori,yosakoi,salpuri,lion dance,dragon dance,kecak,legong,saman,tinikling,dabke,attan,khattak,kazachok,trepak,lezginka,horon,zeibekiko,hasapiko,tarantella,saltarello,furlana,contra dance,ceili,set dance",
      "haka,macarena"],
    // ---- Arts & stories ----
    ["instrument", "arts", "Name a musical instrument", "a musical instrument", { isa: ["Q34379"] },
      "piano,guitar,drum|drums|drum kit,violin,flute,trumpet,saxophone|sax,cello,clarinet,harp,ukulele,bass guitar|bass,trombone,keyboard,harmonica,accordion,xylophone,tuba,banjo,recorder,organ|pipe organ,tambourine,oboe,french horn|horn",
      "viola,double bass,bassoon,piccolo,cornet,euphonium,mandolin,sitar,bagpipes,marimba,vibraphone,glockenspiel,timpani,cymbal|cymbals,bongo|bongos,conga|congas,djembe,steelpan|steel drum,harpsichord,synthesizer,didgeridoo,maracas,castanets,cowbell,lute,lyre,dulcimer,zither,koto,shamisen,erhu,tabla,ocarina,pan flute|panpipes,bugle,sousaphone,melodica",
      "hurdy gurdy,nyckelharpa,hardanger fiddle,crwth,rebec,viola da gamba,theorbo,sackbut,crumhorn,shawm,serpent,ophicleide,cimbalom,hammered dulcimer,santur,oud,saz,baglama,bouzouki,balalaika,domra,gusli,kantele,kora,ngoni,mbira|kalimba|thumb piano,balafon,udu,cajon,talking drum,dhol,mridangam,ghatam,kanjira,veena,sarod,santoor,shehnai,bansuri,harmonium,guzheng,pipa,sheng,suona,dizi,hulusi,gayageum,haegeum,taiko,shakuhachi,hichiriki,biwa,angklung,khene,jaw harp|jew's harp|mouth harp,ondes martenot,mellotron,stylophone,keytar,handpan|hang,waterphone,glass harmonica,celesta,carillon,calliope,bandoneon,concertina,melodeon,uilleann pipes,tin whistle,bodhran,washboard,musical saw,vuvuzela,alphorn,shofar,rainstick,guiro,cabasa,vibraslap,flexatone",
      "theremin,kazoo,triangle"],
    ["painter", "arts", "Name a painter", "a painter", { occ: ["Q1028181"] },
      "pablo picasso|picasso,vincent van gogh|van gogh,leonardo da vinci|da vinci|leonardo,michelangelo,claude monet|monet,rembrandt,frida kahlo|kahlo,salvador dali|dali,andy warhol|warhol,raphael,henri matisse|matisse,paul cezanne|cezanne,pierre auguste renoir|renoir,johannes vermeer|vermeer",
      "gustav klimt|klimt,edvard munch|munch,edgar degas|degas,edouard manet|manet,paul gauguin|gauguin,francisco goya|goya,caravaggio,sandro botticelli|botticelli,titian,peter paul rubens|rubens,diego velazquez|velazquez,el greco,j m w turner|turner,john constable|constable,jackson pollock|pollock,mark rothko|rothko,georgia o'keeffe|o'keeffe,edward hopper|hopper,wassily kandinsky|kandinsky,piet mondrian|mondrian,rene magritte|magritte,georges seurat|seurat,henri de toulouse lautrec|toulouse lautrec,hokusai|katsushika hokusai,jean michel basquiat|basquiat,keith haring|haring,roy lichtenstein|lichtenstein,david hockney|hockney,francis bacon,lucian freud,marc chagall|chagall,joan miro|miro,paul klee|klee,hieronymus bosch|bosch,pieter bruegel|bruegel,albrecht durer|durer,jan van eyck|van eyck,james mcneill whistler|whistler,john singer sargent|sargent,norman rockwell|rockwell,grant wood,winslow homer",
      "hilma af klint,artemisia gentileschi,sofonisba anguissola,judith leyster,rachel ruysch,elisabeth vigee le brun,rosa bonheur,berthe morisot,mary cassatt,suzanne valadon,paula modersohn becker,gwen john,leonora carrington,remedios varo,tamara de lempicka,agnes martin,helen frankenthaler,lee krasner,joan mitchell,bridget riley,paula rego,yayoi kusama,alma thomas,jacob lawrence,romare bearden,kerry james marshall,amy sherald,kehinde wiley,caspar david friedrich,arnold bocklin,ferdinand hodler,egon schiele,oskar kokoschka,max beckmann,otto dix,george grosz,ernst ludwig kirchner,franz marc,august macke,emil nolde,giorgio de chirico,giorgio morandi,amedeo modigliani,umberto boccioni,kazimir malevich,natalia goncharova,ilya repin,ivan aivazovsky,ivan shishkin,arkhip kuindzhi,isaac levitan,akseli gallen kallela,helene schjerfbeck,anders zorn,carl larsson,peder severin kroyer,vilhelm hammershoi,joaquin sorolla,jose de ribera,francisco de zurbaran,bartolome esteban murillo,giotto,duccio,fra angelico,piero della francesca,paolo uccello,andrea mantegna,giovanni bellini,giorgione,tintoretto,paolo veronese,canaletto,tiepolo,jacques louis david,ingres,eugene delacroix|delacroix,gericault,gustave courbet|courbet,jean francois millet,camille corot|corot,camille pissarro|pissarro,alfred sisley|sisley,gustave caillebotte|caillebotte,paul signac|signac,pierre bonnard|bonnard,edouard vuillard|vuillard,odilon redon|redon,henri rousseau,andre derain|derain,georges braque|braque,fernand leger|leger,max ernst,yves tanguy,james ensor,hiroshige,utamaro,qi baishi,xu beihong,raja ravi varma,amrita sher gil,diego rivera,david alfaro siqueiros,jose clemente orozco,rufino tamayo,fernando botero,wifredo lam,tarsila do amaral,emily carr,tom thomson,lawren harris,albert namatjira,sidney nolan,brett whiteley,colin mccahon",
      "bob ross"],
    ["composer", "arts", "Name a composer", "a composer", { occ: ["Q36834"] },
      "wolfgang amadeus mozart|mozart,ludwig van beethoven|beethoven,johann sebastian bach|bach,frederic chopin|chopin,pyotr ilyich tchaikovsky|tchaikovsky,antonio vivaldi|vivaldi,george frideric handel|handel,joseph haydn|haydn,johannes brahms|brahms,franz schubert|schubert,richard wagner|wagner,claude debussy|debussy,hans zimmer|zimmer,john williams",
      "giuseppe verdi|verdi,giacomo puccini|puccini,gioachino rossini|rossini,gustav mahler|mahler,franz liszt|liszt,felix mendelssohn|mendelssohn,robert schumann|schumann,antonin dvorak|dvorak,edvard grieg|grieg,jean sibelius|sibelius,sergei rachmaninoff|rachmaninoff|rachmaninov,igor stravinsky|stravinsky,sergei prokofiev|prokofiev,dmitri shostakovich|shostakovich,maurice ravel|ravel,edward elgar|elgar,gustav holst|holst,ralph vaughan williams|vaughan williams,george gershwin|gershwin,aaron copland|copland,leonard bernstein|bernstein,philip glass,ennio morricone|morricone,danny elfman,howard shore,joe hisaishi,nobuo uematsu,koji kondo,camille saint saens|saint saens,georges bizet|bizet,gabriel faure|faure,hector berlioz|berlioz,henry purcell|purcell,claudio monteverdi|monteverdi,georg philipp telemann|telemann,domenico scarlatti|scarlatti,johann pachelbel|pachelbel,johann strauss,richard strauss,anton bruckner|bruckner,modest mussorgsky|mussorgsky,nikolai rimsky korsakov|rimsky korsakov,bedrich smetana|smetana,leos janacek|janacek,bela bartok|bartok",
      "hildegard of bingen,guillaume de machaut,josquin des prez,palestrina,thomas tallis,william byrd,john dowland,carlo gesualdo|gesualdo,barbara strozzi,francesca caccini,heinrich schutz,dieterich buxtehude|buxtehude,jean baptiste lully|lully,jean philippe rameau|rameau,francois couperin|couperin,marin marais,heinrich ignaz franz biber|biber,arcangelo corelli|corelli,tomaso albinoni|albinoni,giovanni battista pergolesi|pergolesi,jan dismas zelenka|zelenka,christoph willibald gluck|gluck,luigi boccherini|boccherini,carl philipp emanuel bach,antonio salieri|salieri,muzio clementi|clementi,johann nepomuk hummel|hummel,carl maria von weber,fanny mendelssohn,clara schumann,charles valentin alkan|alkan,cesar franck,ernest chausson,lili boulanger,nadia boulanger,cecile chaminade,germaine tailleferre,ethel smyth,amy beach,florence price,rebecca clarke,alexander scriabin|scriabin,nikolai medtner,alexander glazunov|glazunov,mikhail glinka|glinka,mily balakirev,anton arensky,aram khachaturian|khachaturian,alfred schnittke,sofia gubaidulina,arvo part,henryk gorecki,krzysztof penderecki|penderecki,witold lutoslawski,karol szymanowski,gyorgy ligeti|ligeti,gyorgy kurtag,george enescu|enescu,bohuslav martinu,carl nielsen|nielsen,einojuhani rautavaara,kaija saariaho,olivier messiaen|messiaen,pierre boulez|boulez,henri dutilleux,francis poulenc|poulenc,darius milhaud,arthur honegger,edgard varese|varese,iannis xenakis|xenakis,karlheinz stockhausen|stockhausen,paul hindemith|hindemith,kurt weill,alban berg,anton webern|webern,arnold schoenberg|schoenberg,erich wolfgang korngold|korngold,charles ives,morton feldman,steve reich,terry riley,john adams,george crumb,elliott carter,samuel barber,conlon nancarrow,harry partch,toru takemitsu|takemitsu,tan dun,heitor villa lobos|villa lobos,astor piazzolla|piazzolla,alberto ginastera|ginastera,carlos chavez",
      "john cage,erik satie|satie"],
    ["genre", "arts", "Name a music genre", "a music genre", { isa: ["Q188451"] },
      "rock,pop,jazz,hip hop|rap,country,classical|classical music,blues,heavy metal|metal,reggae,electronic|edm|electronic dance music,r and b|rnb|rhythm and blues,punk|punk rock,folk,soul,disco,funk,techno,house,gospel,indie,alternative rock|alternative,k pop|kpop,opera",
      "grunge,ska,reggaeton,dubstep,trap,emo,swing,bluegrass,salsa,samba,bossa nova,flamenco,tango,afrobeat|afrobeats,dancehall,drum and bass,trance,ambient,lo fi|lofi,synthwave,shoegaze,new wave,motown,doo wop,ragtime,big band,bebop,hard rock,progressive rock|prog rock,psychedelic rock,glam rock,death metal,black metal,thrash metal,hardcore punk|hardcore,post rock,trip hop,j pop|jpop,city pop,cumbia,merengue,bachata,zouk,calypso,soca,mariachi,polka,klezmer,celtic music|celtic",
      "zydeco,cajun,chiptune,witch house,gqom,amapiano,kwaito,highlife,juju,mbalax,soukous,benga,taarab,rai,chaabi,gnawa,qawwali,ghazal,bhangra,filmi,enka,kayokyoku,dangdut,kroncong,luk thung,mor lam,trot,fado,morna,rebetiko,schlager,krautrock,coldwave,darkwave,hauntology,plunderphonics,musique concrete,spectral music,drone,noise music|noise,grindcore,crust punk,d beat,mathcore,djent,sludge metal,stoner rock,doom metal,gothic rock,deathrock,post punk,no wave,sophisti pop,jangle pop,twee pop,chamber pop,baroque pop,sunshine pop,bubblegum pop,freakbeat,skiffle,rockabilly,psychobilly,surf rock,exotica,lounge music,tropicalia,sertanejo,forro,choro,baiao,vallenato,champeta,joropo,chicha,huayno,nueva cancion,son cubano,timba,danzon,bolero,ranchera,norteno,banda,tejano,grime,uk garage,jungle,breakbeat,big beat,footwork,jersey club,moombahton,hyperpop,phonk,drill,cloud rap,crunk,bounce,hyphy,g funk,boom bap",
      "yacht rock,vaporwave"],
    ["shakespeare", "arts", "Name a Shakespeare play", "a Shakespeare play", { raw: "?item wdt:P50 wd:Q692 ." },
      "hamlet,romeo and juliet,macbeth,othello,king lear,a midsummer night's dream|midsummer night's dream,the tempest|tempest,julius caesar,much ado about nothing,twelfth night,the merchant of venice|merchant of venice,as you like it,the taming of the shrew|taming of the shrew",
      "richard iii,henry v,antony and cleopatra,the winter's tale|winter's tale,measure for measure,the comedy of errors|comedy of errors,the merry wives of windsor|merry wives of windsor,coriolanus,richard ii,henry iv part 1|henry iv,love's labour's lost,all's well that ends well,cymbeline,troilus and cressida",
      "timon of athens,pericles|pericles prince of tyre,king john,henry vi part 1|henry vi,henry vi part 2,henry vi part 3,henry viii,the two gentlemen of verona|two gentlemen of verona,the two noble kinsmen|two noble kinsmen,edward iii,henry iv part 2,sir thomas more,cardenio",
      "titus andronicus"],
    // Operas are filed inconsistently: a national-opera class (Italian opera…), or a "dramatico-musical
    // work" (shared with ballets and musicals) whose English description says it's an opera.
    ["opera", "arts", "Name an opera", "an opera", { raw: '{ ?item wdt:P31 ?t0 . ?t0 wdt:P279* ?cls . hint:Prior hint:gearing "forward" . FILTER(?cls = wd:Q1344) } UNION { ?item wdt:P31 wd:Q58483083 ; schema:description ?od . FILTER(LANG(?od) = "en" && CONTAINS(LCASE(?od), "opera")) }' },
      "carmen,la traviata,the magic flute|die zauberflote|magic flute,madama butterfly|madame butterfly,la boheme,the marriage of figaro|le nozze di figaro|marriage of figaro,don giovanni,aida,tosca,rigoletto,the barber of seville|il barbiere di siviglia|barber of seville",
      "turandot,nabucco,otello,falstaff,il trovatore,la cenerentola,norma,lucia di lammermoor,l'elisir d'amore,cavalleria rusticana,pagliacci,fidelio,der freischutz,tristan und isolde|tristan and isolde,the ring of the nibelung|der ring des nibelungen|ring cycle,das rheingold,die walkure|the valkyrie,siegfried,gotterdammerung,parsifal,lohengrin,tannhauser,the flying dutchman|der fliegende hollander,salome,elektra,der rosenkavalier,eugene onegin,the queen of spades,boris godunov,rusalka,the bartered bride,orfeo ed euridice,dido and aeneas,porgy and bess,peter grimes,faust,les contes d'hoffmann|the tales of hoffmann,werther,manon,samson and delilah|samson et dalila,pelleas et melisande,cosi fan tutte",
      "wozzeck,lulu,moses und aron,the rake's progress,billy budd,the turn of the screw,death in venice,einstein on the beach,nixon in china,akhnaten,satyagraha,doctor atomic,the death of klinghoffer,lady macbeth of mtsensk,the nose,the love for three oranges,war and peace,the golden cockerel,sadko,prince igor,ruslan and lyudmila,a life for the tsar,jenufa,katya kabanova,the cunning little vixen,the makropulos affair,from the house of the dead,bluebeard's castle,the excursions of mr broucek,l'orfeo,l'incoronazione di poppea,il ritorno d'ulisse in patria,giulio cesare,rinaldo,alcina,ariodante,serse,orlando,hippolyte et aricie,les indes galantes,platee,castor et pollux,armide,atys,idomeneo,la clemenza di tito,the abduction from the seraglio|die entfuhrung aus dem serail,la sonnambula,i puritani,anna bolena,roberto devereux,maria stuarda,don pasquale,simon boccanegra,don carlos|don carlo,la forza del destino,un ballo in maschera,ernani,macbeth,luisa miller,andrea chenier,adriana lecouvreur,fedora,la gioconda,mefistofele,il tabarro,suor angelica,gianni schicchi,la fanciulla del west,la rondine,manon lescaut,les huguenots,le prophete,l'africaine,les troyens,benvenuto cellini,lakme,mireille,thais,dialogues des carmelites,the threepenny opera,mahagonny,die tote stadt,ariadne auf naxos,die frau ohne schatten,arabella,capriccio,hansel and gretel|hansel und gretel,die fledermaus|the bat,the merry widow",
      "hamlet"],
    ["greekgod", "arts", "Name a Greek god or goddess", "a Greek god or goddess", { isa: ["Q22989102"] },
      "zeus,hera,poseidon,athena,apollo,aphrodite,ares,hermes,hades,artemis,dionysus,hephaestus,demeter",
      "hestia,persephone,eros,pan,helios,selene,eos,gaia,uranus,cronus|kronos,rhea,hecate,nemesis,tyche,hypnos,thanatos,iris,hebe,asclepius,morpheus,nyx,chaos,atlas,prometheus,oceanus,tethys,hyperion,themis,mnemosyne",
      "aether,erebus,tartarus,pontus,thalassa,phanes,ananke,chronos,eris,harmonia,enyo,deimos,phobos,priapus,aristaeus,triptolemus,iacchus,zagreus,palaemon,leucothea,glaucus,nereus,proteus,triton,amphitrite,phorcys,ceto,thaumas,eurybia,doris,metis,dione,leto,asteria,perses,pallas,crius,coeus,iapetus,epimetheus,menoetius,phoebe,clymene,styx,boreas,zephyrus,notus,eurus,hesperus,astraea,dike,eirene,eunomia,clotho,lachesis,atropos,kairos,momus,oizys,geras,achlys,apate,philotes,hemera,hymenaios,pothos,himeros,anteros,peitho,plutus,hygieia,panacea,iaso,aceso,epione,telesphorus",
      "nike"],
    // ---- Tech ----
    ["proglang", "tech", "Name a programming language", "a programming language", { isa: ["Q9143"] },
      "python,javascript,java,c,c++,c#,php,ruby,swift,go|golang,rust,kotlin,typescript,sql,r,scratch",
      "perl,lua,dart,scala,elixir,erlang,clojure,lisp|common lisp,scheme,fortran,pascal,delphi,visual basic|vba,objective c,matlab,julia,assembly language|assembly,bash,powershell,groovy,f#,ocaml,prolog,ada,basic,smalltalk,zig,nim,crystal",
      "apl,j,k,forth,factor,befunge,malbolge,whitespace,piet,intercal,lolcode,chef,rockstar,logo,simula,algol,pl i,bcpl,b,modula 2,oberon,eiffel,self,io,racket,idris,agda,coq|rocq,lean,elm,purescript,reasonml,hack,raku,tcl,rexx,awk,snobol,mercury,curry,oz,pony,red,rebol,vala,d,odin,jai,carbon,mojo,gleam,roc,koka,unison,haxe,chapel,ballerina,solidity,vyper,q#,wolfram language|mathematica,sas,stata,abap,rpg,mumps,postscript,tex,verilog,vhdl",
      "cobol,haskell"],
    ["font", "tech", "Name a font", "a font", { isa: ["Q17451"] },
      "arial,times new roman,helvetica,calibri,verdana,courier|courier new,georgia,garamond,futura,impact,roboto,tahoma,trebuchet|trebuchet ms,cambria,segoe ui|segoe,open sans,baskerville,gill sans",
      "bodoni,didot,caslon,palatino,century gothic,franklin gothic,lucida|lucida grande|lucida sans,myriad,frutiger,univers,avenir,gotham,proxima nova,montserrat,lato,source sans|source sans pro,noto|noto sans,ubuntu,inter,san francisco|sf pro,consolas,menlo,monaco,fira sans|fira code,rockwell,clarendon,optima,akzidenz grotesk,eurostile,trajan,copperplate,bebas neue,lobster,pacifico,brush script,cooper black,perpetua,bembo,minion,sabon,plantin,janson",
      "comic neue,atkinson hyperlegible,opendyslexic,fraktur,schwabacher,textura,johnston,transport,rail alphabet,clearview,highway gothic,din,ff meta|meta,officina,scala,mrs eaves,filosofia,template gothic,mistral,peignot,cochin,hoefler text,chronicle,whitney,archer,sentinel,tungsten,knockout,neutraface,brandon grotesque,gilroy,circular,graphik,founders grotesk,akkurat,apercu,neue haas grotesk,nimbus sans,liberation sans,dejavu sans,bitstream vera,charter,iowan old style,hiragino,meiryo,ms mincho,simsun,microsoft yahei,pingfang,batang,gulim,malgun gothic,webdings,zapf dingbats,marlett,courier prime,sitka,bahnschrift,selawik,segoe script,segoe print,ink free,gabriola,candara,constantia,corbel,ebrima,gadugi,leelawadee,nirmala ui,sylfaen,mangal",
      "comic sans|comic sans ms,papyrus,wingdings"],
    ["browser", "tech", "Name a web browser", "a web browser", { isa: ["Q6368"] },
      "google chrome|chrome,firefox|mozilla firefox,safari,microsoft edge|edge,internet explorer|ie,opera",
      "brave,vivaldi,opera gx,tor browser|tor,duckduckgo browser|duckduckgo,samsung internet,chromium,uc browser,yandex browser|yandex,arc|arc browser,mosaic|ncsa mosaic,maxthon,waterfox,pale moon,seamonkey,gnome web|epiphany,konqueror,lynx",
      "worldwideweb|nexus,midas,erwin,violawww,cello,arena,amaya,line mode browser,omniweb,icab,camino,flock,rockmelt,sleipnir,lunascape,avant browser,k meleon,dillo,w3m,links,elinks,netsurf,qutebrowser,min,midori,falkon,otter browser,basilisk,librewolf,floorp,zen browser,ladybird,servo,kiwi browser,puffin,dolphin browser,amazon silk|silk,orion,sidekick,wavebox,thorium,cromite,mullvad browser,iridium,comodo dragon,torch,coc coc,qq browser,360 secure browser,sogou explorer,naver whale|whale",
      "netscape|netscape navigator"],
    ["os", "tech", "Name an operating system", "an operating system", { isa: ["Q9135"] },
      "windows|microsoft windows,macos|mac os|os x,linux,ios,android,ubuntu,chromeos|chrome os",
      "debian,fedora,red hat|rhel|red hat enterprise linux,centos,arch linux|arch,linux mint|mint,opensuse|suse,kali linux|kali,unix,freebsd,openbsd,netbsd,solaris,ms dos|dos,ipados,watchos,tvos,visionos,harmonyos,fire os,tizen,windows xp,windows 7,windows 95,windows 10,windows 11,gentoo,manjaro,pop os|pop!_os,elementary os,zorin os,raspberry pi os|raspbian,slackware",
      "haiku,beos,os 2,amigaos,risc os,plan 9,inferno,qnx,vxworks,freertos,zephyr,fuchsia,reactos,menuetos,kolibrios,serenityos,redox,minix,multics,cp m,gem,geos,nextstep,palm os,symbian,blackberry os,webos,firefox os,sailfish os,ubuntu touch,kaios,meego,maemo,bada,windows phone,windows mobile,windows ce,xenix,aix,hp ux,irix,tru64,z os,mvs,openvms|vms,tops 10,tops 20,rsx 11,contiki,riot,nuttx,qubes os,tails,whonix,nixos,void linux,alpine linux,puppy linux,tiny core linux,knoppix,mageia,solus,lubuntu,xubuntu,kubuntu",
      "templeos"],
    ["console", "tech", "Name a video game console", "a video game console", { isa: ["Q8076"] },
      "playstation|ps1|psx,xbox,nintendo switch|switch,wii,game boy|gameboy,nintendo 64|n64,playstation 2|ps2,playstation 4|ps4,playstation 5|ps5,xbox 360,xbox one,nes|nintendo entertainment system,snes|super nintendo,gamecube,nintendo ds|ds,sega genesis|mega drive|genesis,atari 2600",
      "playstation 3|ps3,playstation portable|psp,playstation vita|ps vita|vita,wii u,nintendo 3ds|3ds,game boy advance|gba,game boy color,dreamcast|sega dreamcast,sega saturn|saturn,game gear,master system|sega master system,xbox series x|xbox series s,steam deck,neo geo,turbografx 16|pc engine,atari jaguar|jaguar,atari lynx|lynx,ouya,intellivision,colecovision,switch 2|nintendo switch 2",
      "vectrex,magnavox odyssey|odyssey,3do,cd i|philips cd i,fairchild channel f|channel f,bally astrocade,atari 5200,atari 7800,neo geo pocket,wonderswan,n gage,apple pippin|pippin,nuon,gizmondo,tapwave zodiac,playdate,evercade,gp2x,sega 32x|32x,sega cd|mega cd,64dd,pokemon mini,game com,sega nomad,pc fx,amiga cd32|cd32,fm towns marty,casio loopy,super cassette vision,arcadia 2001,videopac,zeebo,hyperscan,polymega,analogue pocket,atari vcs",
      "virtual boy"],
    ["social", "tech", "Name a social media app", "a social media app", { isa: ["Q3220391", "Q202833", "Q80261011"] },
      "facebook,instagram,tiktok,twitter|x,snapchat,youtube,whatsapp,linkedin,reddit,pinterest",
      "tumblr,discord,telegram,threads,bluesky,mastodon,twitch,wechat,weibo,line,kakaotalk,vk|vkontakte,quora,flickr,signal,bereal,clubhouse,nextdoor,goodreads,letterboxd,strava,vine,periscope,google plus|google+",
      "friendster,orkut,bebo,hi5,xanga,livejournal,ello,diaspora,friendica,pleroma,misskey,cohost,hive social,post news,gab,parler,truth social,gettr,minds,steemit,mewe,yubo,lemon8,xiaohongshu|rednote,douyin,kuaishou,qzone,renren,mixi,cyworld,draugiem,odnoklassniki,ask fm,yik yak,whisper,path,peach,vero,poparazzi,dispo,airchat,spoutible,plurk,dreamwidth,deviantart,newgrounds,behance,dribbble",
      "myspace"],
    ["filefmt", "tech", "Name a file format", "a file format", { isa: ["Q235557"] },
      "pdf,jpeg|jpg,png,gif,mp3,mp4,docx|doc,txt,zip,html,csv,xlsx|xls,pptx|ppt,wav",
      "svg,webp,heic,tiff|tif,bmp,ico,raw,flac,aac,ogg,m4a,mov,avi,mkv,webm,json,xml,yaml|yml,toml,ini,md|markdown,rtf,odt,epub,mobi,tar,gz|gzip,7z,rar,iso,dmg,exe,apk,ipa,psd,ai,eps,ttf,otf,woff,woff2,sqlite,dwg,stl,obj,fbx,gltf,midi|mid",
      "flif,jxl|jpeg xl,avif,jp2|jpeg 2000,dng,exr|openexr,hdr,pcx,tga,xcf,kra,ora,djvu,cbz,cbr,fb2,azw,chm,hlp,wpd,lwp,sxw,ps,dvi,mus,mscz,ly|lilypond,abc,mod,xm,s3m,it,vgm,nsf,spc,sid,opus,ape,wv|wavpack,tta,dsf,aiff,au,ra,wma,wmv,asf,flv,3gp,rm,vob,ts,m2ts,mxf,r3d,braw,nc,hdf5,parquet,avro,orc,feather,arrow,pickle,npy,mat,fits,netcdf,grib,shp,kml,gpx,geojson,las,ply,3mf,step,iges,blend,ma,mb,max,c4d,usd,usdz,vrml,x3d",
      ""],
    // ---- Brands ----
    ["carbrand", "brands", "Name a car brand", "a car brand", { isa: ["Q786820", "Q10429667"] },
      "toyota,ford,honda,chevrolet|chevy,bmw,mercedes benz|mercedes,tesla,volkswagen|vw,audi,nissan,hyundai,kia,subaru,mazda,jeep,dodge,ferrari,lamborghini,porsche,volvo,lexus,jaguar,cadillac,buick,chrysler,gmc",
      "land rover|range rover,mini,fiat,alfa romeo,maserati,bentley,rolls royce,aston martin,mclaren,bugatti,peugeot,renault,citroen,skoda,seat,opel,vauxhall,lincoln,acura,infiniti,genesis,mitsubishi,suzuki,isuzu,lotus,pagani,koenigsegg,rivian,lucid,polestar,byd,geely,saab,ram,tata,mahindra",
      "lada,trabant,wartburg,dacia,moskvitch,tatra,proton,perodua,holden,daewoo,ssangyong,hindustan,maruti|maruti suzuki,chery,great wall,haval,nio,xpeng,li auto,hongqi,wuling,changan,dongfeng,faw,jac,roewe,mg,rover,triumph,austin,morris,hillman,sunbeam,humber,riley,wolseley,talbot,simca,panhard,facel vega,hispano suiza,isotta fraschini,lancia,autobianchi,innocenti,de tomaso,bizzarrini,spyker,daf,donkervoort,borgward,nsu,horch,dkw,wanderer,maybach,smart,studebaker,packard,hudson,nash,amc,tucker,edsel,plymouth,desoto,oldsmobile,pontiac,mercury,saturn,hummer,scion,fisker,karma,vector,saleen,shelby,hennessey,rimac,morgan,caterham,tvr,noble,ginetta,ariel,bristol,jensen,reliant,alpine,venturi,ligier,aixam",
      "delorean,yugo|zastava"],
    ["airline", "brands", "Name an airline", "an airline", { isa: ["Q46970"] },
      "delta air lines|delta,american airlines|american,united airlines|united,southwest airlines|southwest,british airways,emirates,lufthansa,air france,qantas,ryanair,easyjet,jetblue,air canada,klm,singapore airlines,alaska airlines,spirit airlines|spirit,virgin atlantic",
      "qatar airways,etihad|etihad airways,turkish airlines,cathay pacific,japan airlines|jal,all nippon airways|ana,korean air,asiana,air india,indigo,iberia,ita airways|alitalia,scandinavian airlines|sas,finnair,swiss|swiss international air lines,austrian airlines,aer lingus,icelandair,norwegian,wizz air,vueling,air new zealand,virgin australia,jetstar,latam,avianca,aeromexico,copa airlines,westjet,frontier airlines|frontier,hawaiian airlines,allegiant air|allegiant,sun country,aeroflot,el al,saudia,ethiopian airlines,egyptair,kenya airways,south african airways,royal air maroc,thai airways,malaysia airlines,garuda indonesia,philippine airlines,vietnam airlines,cebu pacific,airasia,china airlines,eva air,air china,china eastern,china southern,hainan airlines",
      "royal brunei,druk air,biman,air seychelles,air mauritius,air tahiti nui,fiji airways,air niugini,solomon airlines,air vanuatu,nauru airlines,air kiribati,air greenland,atlantic airways,loganair,aurigny,wideroe,airbaltic,lot polish airlines|lot,tarom,air serbia,croatia airlines,luxair,air malta,aegean airlines|aegean,pegasus airlines|pegasus,sunexpress,uzbekistan airways,air astana,azerbaijan airlines,ariana afghan airlines,pakistan international airlines|pia,srilankan airlines,nepal airlines,buddha air,yeti airlines,lao airlines,bangkok airways,nok air,vietjet,bamboo airways,scoot,peach,skymark,jeju air,air busan,spring airlines,sichuan airlines,xiamen airlines,air macau,hk express,air zimbabwe,air botswana,taag angola airlines|taag,air tanzania,uganda airlines,rwandair,asky airlines|asky,air senegal,air peace,air algerie,tunisair,gulf air,kuwait airways,oman air,flydubai,air arabia,royal jordanian,middle east airlines,iran air,mahan air,aerolineas argentinas,gol,azul,sky airline,jetsmart,boliviana de aviacion,conviasa,cubana,bahamasair,caribbean airlines,liat,cayman airways,winair,porter airlines|porter,flair airlines|flair,harbour air,calm air,twa,eastern air lines,braniff,northwest airlines,continental airlines,us airways,virgin america",
      "pan am,air koryo"],
    ["softdrink", "brands", "Name a soft drink", "a soft drink", { isa: ["Q147538"] },
      "coca cola|coke,pepsi,sprite,fanta,dr pepper,mountain dew,7 up|7up|seven up,root beer,ginger ale,diet coke,coke zero,canada dry",
      "a and w|a&w root beer,barq's,mug root beer|mug,sunkist,crush,schweppes,fresca,mello yello,sierra mist|starry,rc cola|royal crown cola,squirt,vernors,cheerwine,big red,jarritos,inca kola,guarana antarctica,tango,lilt,ting,orangina,club mate,fritz kola,afri cola,almdudler,kas,mirinda,pepsi max,tab",
      "moxie,ale 8 one,faygo,cel ray,sun drop,kickapoo joy juice,shasta,bundaberg,solo,kola champagne,postobon,kuat,sukita,sinalco,spezi,bionade,ramune,calpis|calpico,mitsuya cider,pocari sweat,chilsung cider,milkis,thums up,limca,maaza,frooti,appy fizz,vimto,barr,dandelion and burdock,tizer,lucozade,ribena,kofola,cockta,tarhun,buratino,laimon fresh,chinotto,beverly,josta,ok soda,surge,jolt cola,pepsi blue",
      "irn bru,crystal pepsi"],
    ["supermarket", "brands", "Name a supermarket chain", "a supermarket chain", { isa: ["Q18043413"] },
      "walmart,kroger,costco,target,whole foods|whole foods market,trader joe's,aldi,safeway,publix,tesco,sainsbury's,asda,lidl,carrefour,albertsons",
      "wegmans,h e b|heb,meijer,food lion,giant eagle,stop and shop,hy vee,winn dixie,shoprite,sprouts|sprouts farmers market,fred meyer,ralphs,vons,jewel osco,harris teeter,morrisons,waitrose,co op|coop,iceland,marks and spencer|m and s,edeka,rewe,kaufland,netto,penny,auchan,e leclerc|leclerc,intermarche,casino,monoprix,mercadona,dia,esselunga,migros,albert heijn,jumbo,delhaize,colruyt,woolworths,coles,iga,loblaws,sobeys,metro,no frills",
      "hannaford,ingles,brookshire's,schnucks,dierbergs,market basket,price chopper,tops markets|tops,weis markets|weis,giant food,lowes foods,food 4 less,smart and final,stater bros,winco foods|winco,raley's,bashas',fry's,smith's,king soopers,dillons,qfc,mariano's,pick 'n save,festival foods,cub foods,lunds and byerlys,kowalski's,fareway,rouses,lucky,save mart,gelson's,bristol farms,earth fare,natural grocers,fresh thyme,the fresh market,booths,budgens,londis,spar,nisa,costcutter,supervalu,dunnes stores,hofer,billa,interspar,tegut,globus,famila,biedronka,zabka,prisma,k citymarket,s market,ica,willys,hemkop,kiwi,rema 1000,meny,fotex,bilka,hoogvliet,plus,dirk,vomar,denner,volg,shoprite,pick n pay,checkers,dmart,big bazaar,fairprice,cold storage,big c,lotus's,aeon,ito yokado,seiyu,e mart,lotte mart,homeplus,px mart,wellcome,parknshop,hema,rt mart,yonghui",
      "piggly wiggly,erewhon"],
    ["fastfood", "brands", "Name a fast-food chain", "a fast-food chain", { isa: ["Q18509232"] },
      "mcdonald's|mcdonalds,burger king,kfc|kentucky fried chicken,subway,wendy's,taco bell,pizza hut,domino's|dominos,chick fil a,starbucks,dunkin|dunkin donuts,popeyes,chipotle,sonic|sonic drive in,arby's,five guys,in n out|in n out burger,jack in the box",
      "panda express,little caesars,papa john's,dairy queen,carl's jr|carl's jr,hardee's,whataburger,shake shack,culver's,raising cane's,wingstop,del taco,el pollo loco,qdoba,panera|panera bread,jimmy john's,jersey mike's,firehouse subs,white castle,krystal,checkers,rally's,zaxby's,bojangles,church's chicken|church's,long john silver's,a and w restaurants|a&w,steak n shake,nando's,greggs,pret a manger|pret,tim hortons,harvey's,mary brown's,mos burger,lotteria,hungry jack's,red rooster,quick,max burgers",
      "pollo campero,chicken treat,el pollo tropical|pollo tropical,wienerschnitzel,der wienerschnitzel,nathan's famous,portillo's,cook out,freddy's,checkers drive in,krispy kreme,tim ho wan,yoshinoya,sukiya,matsuya,coco ichibanya,ippudo,first kitchen,freshness burger,mister donut,chowking,greenwich pizza,mang inasal,max's,bonchon,kyochon,genesis bbq,nene chicken,goobne,pelicana,mom's touch,burger king korea,texas chicken,chicken licken,steers,wimpy,galito's,debonairs,romans pizza,spur,hesburger,burger bar,telepizza,goiko,vapiano,nordsee,kochlöffel,burgerme,haci baba,charleys,teremok,vkusno i tochka",
      "jollibee"],
    ["clothing", "brands", "Name a clothing or shoe brand", "a clothing or shoe brand", { raw: '?item wdt:P452|wdt:P1056 ?x0 . ?x0 wdt:P279* ?ind . hint:Prior hint:gearing "forward" . FILTER(?ind IN (wd:Q11828862, wd:Q22676, wd:Q161928, wd:Q607081, wd:Q12684, wd:Q645292, wd:Q11460))', isa: ["Q1941779"] },
      "nike,adidas,puma,gucci,zara,h and m|h&m,levi's|levis,gap,uniqlo,under armour,converse,vans,reebok,new balance,ralph lauren|polo ralph lauren,calvin klein,tommy hilfiger,louis vuitton,chanel,prada",
      "lacoste,hugo boss|boss,versace,burberry,armani|giorgio armani,dior,hermes,balenciaga,fendi,givenchy,valentino,yves saint laurent|saint laurent|ysl,dolce and gabbana|dolce&gabbana,the north face|north face,patagonia,columbia,timberland,dr martens|doc martens,birkenstock,ugg,skechers,asics,fila,champion,carhartt,abercrombie and fitch|abercrombie,hollister,american eagle,old navy,banana republic,j crew,forever 21,primark,mango,massimo dutti,bershka,pull and bear,shein,lululemon,gymshark,supreme,stussy,off white,crocs",
      "acne studios,a p c,our legacy,ganni,cos,arket,weekday,monki,filippa k,marimekko,ecco,camper,clarks,church's,loake,red wing,alden,allen edmonds,grenson,tricker's,paraboot,blundstone,r m williams,veja,allbirds,hoka,on running|on,salomon,merrell,keen,teva,chaco,saucony,brooks,mizuno,karhu,diadora,kappa,le coq sportif,umbro,ellesse,sergio tacchini,hummel,lotto,joma,anta,li ning,xtep,peak,onitsuka tiger,visvim,kapital,neighborhood,wtaps,undercover,comme des garcons,issey miyake,yohji yamamoto,sacai,junya watanabe,bape|a bathing ape,evisu,edwin,momotaro,iron heart,naked and famous,nudie jeans,dr denim,cheap monday,ksubi,rag and bone,everlane,reformation,madewell,aritzia,roots,canada goose,arc'teryx|arcteryx,mountain equipment,rab,haglofs,fjallraven,norrona,helly hansen,peak performance,mammut,ortovox,icebreaker,smartwool",
      "crocs"],
    ["candy", "brands", "Name a candy or chocolate bar", "a candy or chocolate bar", { isa: ["Q1361086", "Q5159627", "Q185583"] },
      "snickers,kit kat|kitkat,twix,m and m's|m&m's|m and ms,reese's|reese's peanut butter cups,hershey bar|hershey's,skittles,starburst,milky way,mars|mars bar,three musketeers|3 musketeers,butterfinger,toblerone,ferrero rocher,haribo|gummy bears,jolly rancher,twizzlers,sour patch kids,nerds,lollipop|lolly",
      "baby ruth,almond joy,mounds,100 grand,payday,heath,whatchamacallit,zero,charleston chew,tootsie roll,laffy taffy,airheads,swedish fish,mike and ike,hot tamales,junior mints,milk duds,whoppers,rolo,crunch|nestle crunch,aero,bounty,galaxy,dairy milk|cadbury dairy milk,crunchie,flake,wispa,double decker,boost,picnic,lion bar|lion,yorkie,smarties,maltesers,buttons,milkybar,curly wurly,fudge,caramac,toffee crisp,fry's chocolate cream,turkish delight,kinder bueno,kinder surprise|kinder egg,milka,ritter sport,lindt,godiva,pez,mentos,tic tac,altoids,life savers,werther's original|werther's,chupa chups",
      "idaho spud,abba zaba,big hunk,look,cherry mash,valomilk,goo goo cluster,clark bar,zagnut,chick o stick,bit o honey,mary jane,necco wafers,squirrel nut zippers,sugar daddy,slo poke,black jack,fireballs|atomic fireball,boston baked beans,lemonheads,mike and ike,bottle caps,dots,razzles,fun dip,pixy stix|pixie stix,ring pop,push pop,baby bottle pop,sugar babies,dum dums,charms blow pop|blow pop,good and plenty,jujyfruits,chuckles,red vines,big league chew,wax bottles|nik l nip,candy buttons,smarties us,sweetarts,nerds rope,curly wurly,walnut whip,fry's turkish delight,tunnock's caramel wafer|tunnock's,tim tam,violet crumble,cherry ripe,freddo,caramello,perky nana,crunchie,polly waffle,picnic,flake,cadbury creme egg|creme egg,hanuta,duplo,mon cheri,raffaello,merci,toffifee,knoppers,pocky,hi chew,white rabbit,koala's march,meiji,lotte,ghana chocolate,black thunder,alfajor,sonho de valsa,bis,prestigio,sublime,tableta,mazapan de la rosa|de la rosa,pelon pelo rico,duvalin,lucas",
      "pocky"],
  ];

  // Build prompt objects. Offline lists are parsed lazily into key -> { d: display, t: tier }.
  function parseList(lists) {
    const map = new Map(), tiers = ["c", "u", "r", "t"];
    lists.forEach((str, ti) => {
      String(str || "").split(",").forEach((entry) => {
        const alts = entry.split("|").map((x) => x.trim()).filter(Boolean);
        if (!alts.length) return;
        const ent = { d: titleCase(alts[0]), t: tiers[ti] };
        alts.forEach((a) => { const k = keyOf(a); if (!k) return; if (!map.has(k) || ti === 3) map.set(k, ent); });
      });
    });
    return map;
  }
  const PROMPTS = RAW.map((r) => {
    const p = { id: r[0], pack: r[1], text: r[2], noun: r[3], w: r[4], builtin: true, _l: [r[5], r[6], r[7], r[8]], _map: null };
    Object.defineProperty(p, "lmap", { get() { if (!this._map) this._map = parseList(this._l); return this._map; } });
    return p;
  });
  const PROMPT_BY_ID = new Map(PROMPTS.map((p) => [p.id, p]));
  // Prompts whose answers are names (shown in Title Case when they come from the offline lists).
  const PROPER = new Set(["africa", "asia", "landlocked", "usstate", "eucity", "capital", "river", "mountain", "island", "desert", "volcano", "lake", "waterfall", "constellation", "planet", "dinosaur", "dogbreed", "catbreed", "videogame", "chessopening", "painter", "composer", "shakespeare", "opera", "greekgod", "font", "browser", "os", "console", "social", "carbrand", "airline", "softdrink", "supermarket", "fastfood", "clothing", "candy", "language", "currency"]);
  const SMALL = new Set(["a", "an", "and", "the", "of", "in", "on", "de", "del", "da", "di", "du", "la", "le", "von", "van", "der", "y", "e", "for", "to", "at"]);
  const titleWords = (s) => cleanText(s, 60).split(" ").map((w, i) => (i > 0 && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
  // How to show an accepted answer: the player's own capitals, else Wikidata's label, else a tidy list form.
  function displayOf(p, raw, hit, look, k) {
    const typed = cleanText(raw, 60);
    if (/[A-Z\u00c0-\u00de]/.test(typed) && (!hit || !hit.fuzzy)) return typed;
    if (look && look.found && keyOf(look.label) === k) return titleCase(look.label);
    if (hit) return hit.fuzzy || keyOf(hit.d) === k ? (PROPER.has(p.id) ? titleWords(hit.d) : hit.d) : titleCase(typed);
    return PROPER.has(p.id) ? titleWords(typed) : titleCase(typed);
  }

  // =====================================================================
  //  Persistence: State.data.appData.oddlyright
  // =====================================================================
  const LIMITS = { cache: 260, dm: 320, wp: 140, countsPerPrompt: 160, hist: 40, daily: 400 };
  function store() {
    const ad = S().appData || (S().appData = {});
    let o = ad.oddlyright;
    if (!o || typeof o !== "object" || Array.isArray(o)) o = ad.oddlyright = {};
    if (!o.settings || typeof o.settings !== "object") o.settings = {};
    if (typeof o.settings.sound !== "boolean") o.settings.sound = true;
    if (o.settings.engine !== "offline") o.settings.engine = "online";
    if (!o.unl || typeof o.unl !== "object") o.unl = { tx: null };
    ["daily", "archive", "counts", "cache", "dm", "wp"].forEach((k) => { if (!o[k] || typeof o[k] !== "object" || Array.isArray(o[k])) o[k] = {}; });
    if (!Array.isArray(o.packs)) o.packs = [];
    if (!o.unlUse || typeof o.unlUse !== "object") o.unlUse = { d: "", n: 0 };
    const st = o.stats && typeof o.stats === "object" ? o.stats : (o.stats = {});
    ["games", "best", "total", "maxStreak"].forEach((k) => { if (typeof st[k] !== "number" || !isFinite(st[k])) st[k] = 0; });
    if (!st.tiers || typeof st.tiers !== "object") st.tiers = {};
    if (!Array.isArray(st.hist)) st.hist = [];
    return o;
  }
  let saveTimer = 0;
  function save(now) {
    clearTimeout(saveTimer);
    if (now) { try { State.save(); } catch (e) {} return; }
    saveTimer = setTimeout(() => { try { State.save(); } catch (e) {} }, 400);
  }
  // Bounded map in appData: { key: [timestamp, value] }; the oldest entries are dropped.
  function bput(name, k, v) {
    const m = store()[name]; m[k] = [Date.now(), v];
    const keys = Object.keys(m), lim = LIMITS[name] || 200;
    if (keys.length > lim) keys.sort((a, b) => (m[a][0] || 0) - (m[b][0] || 0)).slice(0, keys.length - lim).forEach((x) => delete m[x]);
    save();
  }
  function bget(name, k) { const m = store()[name], e = m && m[k]; return Array.isArray(e) && e.length === 2 ? e[1] : undefined; }

  // =====================================================================
  //  Unlimited entitlement (pretend purchase)
  // =====================================================================
  const PRICE = 2.99, ITEM = "Oddly Right Unlimited", VENDOR = "Oddly Right";
  const txList = () => { const b = S().bank; return b && Array.isArray(b.transactions) ? b.transactions : []; };
  function entitled() {
    const id = store().unl.tx; if (!id) return false;
    const tx = txList().find((t) => t && t.id === id);
    return !!(tx && !tx.refunded);
  }
  function restorePurchase() {
    const tx = txList().find((t) => t && t.vendor === VENDOR && t.item === ITEM && !t.refunded);
    store().unl.tx = tx ? tx.id : null; save(true);
    return !!tx;
  }

  // =====================================================================
  //  Answer engine
  // =====================================================================
  const WDQS = "https://query.wikidata.org/sparql";
  const TIMEOUT = 8000;  // one request
  const LOOK_MS = 9000;  // one answer check (a search request plus a class check)
  const NET = { inflight: 0, queue: [], max: 2, ctrls: new Set(), requests: 0 };
  const ENG = { down: 0, reason: "", listeners: new Set(), timer: 0, last: "", slow: 0 };
  // Side services back off on their own after a failure (they never take the main engine down).
  const SIDE = { dm: 0, wp: 0 };
  const sideDown = (k, err) => { if (err && err.code === "abort") return; SIDE[k] = Date.now() + (err && err.code === 429 ? 180000 : 60000); };
  const mem = new Map(); // in-memory cache of online lookups (also persisted, bounded)
  function settings() { return store().settings; }
  function engineMode() { return settings().engine === "offline" ? "off-setting" : Date.now() < ENG.down ? "off-fallback" : "online"; }
  function emitEngine() {
    const m = engineMode(); if (m === ENG.last) return; ENG.last = m;
    ENG.listeners.forEach((fn) => { try { fn(m); } catch (e) {} });
  }
  // A slow or failed lookup only affects that answer (the player can try it again). Only a run of
  // failures in a row (3 slow / 5xx / bad replies, or 2 network errors) or a 429 switches to the
  // built-in lists for a while. Requests we cancel ourselves (closing the window) never count.
  function markDown(err) {
    const code = err && err.code;
    if (code === "abort") return;
    if (code !== 429 && ++ENG.slow < (code === "network" ? 2 : 3)) return;
    ENG.slow = 0;
    const ms = code === 429 ? 120000 : code === "network" ? 45000 : 30000;
    ENG.down = Date.now() + ms;
    ENG.reason = code === 429 ? "busy" : code === "json" ? "bad reply" : code === "network" ? "unreachable" : "slow";
    clearTimeout(ENG.timer); ENG.timer = setTimeout(emitEngine, ms + 50);
    emitEngine();
  }
  function markUp() { ENG.slow = 0; if (ENG.down) { ENG.down = 0; ENG.reason = ""; clearTimeout(ENG.timer); } emitEngine(); }

  // Resolves false when a request may start, true when it was cancelled while waiting.
  function slot() { return new Promise((res) => { if (NET.inflight < NET.max) { NET.inflight++; res(false); } else NET.queue.push(res); }); }
  function release() { NET.inflight = Math.max(0, NET.inflight - 1); const n = NET.queue.shift(); if (n) { NET.inflight++; n(false); } }
  // A plain GET (no custom headers, so no CORS preflight; no referrer, no cookies).
  async function getJSON(url, ms) {
    if (await slot()) throw Object.assign(new Error("abort"), { code: "abort" }); // cancelled while queued
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    if (ctrl) NET.ctrls.add(ctrl);
    let timedOut = false;
    const t = setTimeout(() => { timedOut = true; if (ctrl) ctrl.abort(); }, ms || TIMEOUT);
    // Why a request failed: our own timeout, our own cancel (window closed), or the network.
    const failCode = () => (timedOut ? "timeout" : ctrl && ctrl.orStopped ? "abort" : "network");
    NET.requests++;
    try {
      let r;
      try { r = await fetch(url, { signal: ctrl ? ctrl.signal : undefined, credentials: "omit", referrerPolicy: "no-referrer", cache: "default" }); }
      catch (e) { const c = failCode(); throw Object.assign(new Error(c), { code: c }); }
      if (r.status === 429) throw Object.assign(new Error("rate limited"), { code: 429 });
      if (!r.ok) throw Object.assign(new Error("http " + r.status), { code: r.status });
      let txt;
      try { txt = await r.text(); } catch (e) { const c = failCode(); throw Object.assign(new Error(c), { code: c }); }
      try { return JSON.parse(txt); } catch (e) { throw Object.assign(new Error("malformed JSON"), { code: "json" }); }
    } finally { clearTimeout(t); if (ctrl) NET.ctrls.delete(ctrl); release(); }
  }
  // Cancel everything in flight or queued (the window closed). Not a network failure.
  function abortAll() {
    NET.queue.splice(0).forEach((wake) => wake(true));
    NET.ctrls.forEach((c) => { try { c.orStopped = true; c.abort(); } catch (e) {} });
  }
  const withTimeout = (p, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(Object.assign(new Error("timeout"), { code: "timeout" })), ms); p.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); }); });

  // ---- SPARQL building (user text is sanitised AND escaped before it goes into a string literal) ----
  function cleanForSearch(s) {
    let t = String(s == null ? "" : s).normalize("NFC").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, " ");
    try { t = t.replace(/[^\p{L}\p{M}\p{N} '’\-.&+#,!:()]/gu, " "); } catch (e) { t = t.replace(/[^A-Za-z0-9À-ɏ '\-.&+#,!:()]/g, " "); }
    return t.replace(/\s+/g, " ").trim().slice(0, 60);
  }
  const sparqlStr = (s) => '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t") + '"';
  const QID = /^Q[1-9]\d{0,11}$/;
  const FWD = ' hint:Prior hint:gearing "forward" .';
  const inList = (v, qs) => "FILTER(?" + v + " IN (" + qs.filter((q) => QID.test(q)).map((q) => "wd:" + q).join(", ") + "))";
  function whereOf(w) {
    const blocks = [];
    if (w.isa && w.isa.length) blocks.push("?item wdt:P31|wdt:P279 ?c0 . ?c0 wdt:P279* ?cls ." + FWD + " " + inList("cls", w.isa));
    if (w.inst && w.inst.length) blocks.push("?item wdt:P31 ?cls . " + inList("cls", w.inst));
    if (w.taxon && w.taxon.length) blocks.push("?item wdt:P171* ?anc ." + FWD + " " + inList("anc", w.taxon));
    if (w.occ && w.occ.length) blocks.push("?item wdt:P106 ?o0 . ?o0 wdt:P279* ?occ ." + FWD + " " + inList("occ", w.occ));
    if (w.raw) blocks.push(w.raw);
    let body = blocks.length === 1 ? blocks[0] : blocks.map((b) => "{ " + b + " }").join(" UNION ");
    if (w.and) body += " " + w.and;
    return body;
  }
  // Custom prompts: a user-chosen class can be a normal class, a taxon or an occupation.
  const customWhere = (qids) => ({ isa: qids, taxon: qids, occ: qids });
  // Step 1: a plain entity search (cheap). Step 2: a class check for the few hits that really match
  // the answer, walking up from those items only. One combined query let the optimizer start the
  // P279*/P171* walk from the class end, which often took 10-25 s.
  function searchQuery(terms) {
    return "SELECT ?q ?item ?itemLabel ?itemDescription ?sl ?ord ?mt WHERE {\n" +
      " VALUES ?q { " + terms.map(sparqlStr).join(" ") + " }\n" +
      ' SERVICE wikibase:mwapi { bd:serviceParam wikibase:api "EntitySearch"; wikibase:endpoint "www.wikidata.org"; mwapi:search ?q; mwapi:language "en"; mwapi:limit "10". ?item wikibase:apiOutputItem mwapi:item. ?ord wikibase:apiOrdinal true. ?mt wikibase:apiOutput "match/@text". }\n' +
      " ?item wikibase:sitelinks ?sl .\n" +
      ' SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }\n} LIMIT 40';
  }
  function classQuery(w, qids) {
    return "SELECT DISTINCT ?item ?title WHERE {\n VALUES ?item { " + qids.filter((q) => QID.test(q)).map((q) => "wd:" + q).join(" ") + " }\n " +
      whereOf(w) + "\n OPTIONAL { ?art schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title . }\n} LIMIT 20";
  }
  const sparqlURL = (q) => WDQS + "?format=json&query=" + encodeURIComponent(q);
  function rowsOf(json) {
    if (!json || typeof json !== "object" || !json.results || !Array.isArray(json.results.bindings)) throw Object.assign(new Error("malformed JSON"), { code: "json" });
    return json.results.bindings.map((b) => {
      const v = (k) => (b && b[k] && typeof b[k].value === "string" ? b[k].value : "");
      const qid = (v("item").match(/\/(Q\d+)$/) || [])[1] || "";
      return { q: v("q"), qid, label: v("itemLabel"), desc: v("itemDescription"), sl: parseInt(v("sl"), 10) || 0, ord: parseInt(v("ord"), 10) || 0, mt: v("mt"), title: v("title") };
    }).filter((r) => QID.test(r.qid));
  }
  // Pick the best search hit: an exact label first, then a label that contains the answer as a
  // whole word, then an exact alias match, then search rank (the original spelling before the singular).
  // Entity search matches prefixes, so a hit must really be the answer: the label or matched alias
  // equals it, contains it as whole words, or is within a small typo of it ("carro" is not "carrot").
  const cmpTuple = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
  const hasWords = (hay, needle) => !!needle && (" " + norm(hay) + " ").indexOf(" " + needle + " ") >= 0;
  const GENERIC = new Set(("the of and lake lakes river rivers island islands isle mount mountain mountains volcano desert falls fall waterfall city town state country " +
    "republic kingdom sea ocean bay gulf cape port fort saint st san santa new north south east west northern southern great little big upper lower old " +
    "red blue black white green yellow grand royal national united central fruit dog cat breed bird fish game games sport language bread cheese sauce " +
    "cake pasta music art font brand company airline airlines car cars drink candy bar opera play god goddess").split(" "));
  // `guessed`: the search term is our singular guess, not what the player typed ("Paris" -> "pari"),
  // so only an exact label / alias match counts for it.
  function closeEnough(r, guessed) {
    const qk = keyOf(r.q), qn = norm(r.q); if (!qk) return false;
    if (keyOf(r.label) === qk || keyOf(r.mt) === qk) return true;
    if (guessed) return false;
    // "Island" must not pass as "Long Island": containment only counts for a specific word.
    const specific = qn.split(" ").some((w) => w.length > 2 && !GENERIC.has(w));
    if (specific && qk.length >= 3 && (hasWords(r.label, qn) || hasWords(r.mt, qn))) return true;
    const max = qk.length >= 9 ? 2 : qk.length >= 5 ? 1 : 0;
    return max > 0 && (lev(qk, keyOf(r.mt), max) <= max || lev(qk, keyOf(r.label), max) <= max);
  }
  function pickRow(rows, terms) {
    const tk = terms.map(keyOf);
    let best = null, bestS = null;
    rows.forEach((r) => {
      const qk = keyOf(r.q), lk = keyOf(r.label), mk = keyOf(r.mt), qn = norm(r.q);
      const ti = Math.max(0, tk.indexOf(qk));
      if (!closeEnough(r, ti > 0)) return;
      const s = [lk === qk ? 0 : 1, hasWords(r.label, qn) ? 0 : 1, mk === qk ? 0 : 1, ti, r.ord];
      if (!bestS || cmpTuple(s, bestS) < 0) { best = r; bestS = s; }
    });
    return best;
  }
  async function sparqlLookup(w, answer, ms) {
    const a = cleanForSearch(answer); if (!a) return { found: false };
    const budget = ms || LOOK_MS, t0 = Date.now();
    const terms = [a];
    const n = norm(a), vs = variants(n);
    if (vs.length > 1 && keyOf(vs[1]) !== keyOf(a)) terms.push(vs[1]);
    const tk = terms.map(keyOf);
    const rows = rowsOf(await getJSON(sparqlURL(searchQuery(terms)), clamp(budget - 2000, 2500, 8000)));
    // Items with no sitelinks at all are mostly stubs or misfiled data (a "drummer" military rank
    // filed under musical instruments), so they don't count as online proof; the offline lists still can.
    const cands = rows.filter((r) => r.sl >= 1 && closeEnough(r, Math.max(0, tk.indexOf(keyOf(r.q))) > 0));
    if (!cands.length) return { found: false }; // nothing by that name at all: a quick, definite "no"
    const ids = [];
    cands.slice().sort((x, y) => x.ord - y.ord).forEach((r) => { if (ids.length < 8 && ids.indexOf(r.qid) < 0) ids.push(r.qid); });
    const json2 = await getJSON(sparqlURL(classQuery(w, ids)), clamp(budget - (Date.now() - t0), 2500, 8000));
    if (!json2 || !json2.results || !Array.isArray(json2.results.bindings)) throw Object.assign(new Error("malformed JSON"), { code: "json" });
    const ok = new Map();
    json2.results.bindings.forEach((b) => {
      const qid = ((b && b.item && typeof b.item.value === "string" ? b.item.value : "").match(/\/(Q\d+)$/) || [])[1];
      if (qid && QID.test(qid) && !ok.get(qid)) ok.set(qid, b.title && typeof b.title.value === "string" ? b.title.value : "");
    });
    const okRows = cands.filter((r) => ok.has(r.qid)).map((r) => Object.assign({}, r, { title: ok.get(r.qid) }));
    const r = pickRow(okRows, terms);
    if (!r) return { found: false };
    // How well known the NAME is: a common answer often matches a minor duplicate item ("dog" ->
    // Canis familiaris, 7 sites) while the main item fails the class check. Count every hit called
    // exactly this (label or alias) - at half weight when it is a different kind of thing.
    const qk = keyOf(r.q), same = (x) => keyOf(x.label) === qk || keyOf(x.mt) === qk;
    let sl = r.sl;
    okRows.forEach((x) => { if (same(x)) sl = Math.max(sl, x.sl); });
    rows.forEach((x) => { if (same(x)) sl = Math.max(sl, Math.round(x.sl / 2)); });
    const label = r.label && !QID.test(r.label) ? r.label : r.mt && !QID.test(r.mt) ? r.mt : titleCase(a); // no English label -> the matched text
    return { found: true, qid: r.qid, label: cleanText(label, 80), desc: cleanText(r.desc, 160), sl: clamp(sl, 0, 100000), title: cleanText(r.title, 200), mt: cleanText(r.mt, 80) };
  }
  // Datamuse word frequency (occurrences per million words). Single words / short phrases only.
  async function wordFreq(n) {
    if (!n || n.length > 40 || n.split(" ").length > 3) return null;
    const c = bget("dm", n); if (c !== undefined) return c;
    if (Date.now() < SIDE.dm) return null;
    const word = n.replace(/[*?@#]/g, "");
    let json;
    try { json = await getJSON("https://api.datamuse.com/words?sp=" + encodeURIComponent(word) + "&md=f&max=1", 5000); }
    catch (e) { sideDown("dm", e); throw e; }
    let f = null;
    if (Array.isArray(json) && json[0] && typeof json[0].word === "string" && norm(json[0].word) === norm(word) && Array.isArray(json[0].tags)) {
      const tag = json[0].tags.find((t) => typeof t === "string" && /^f:[\d.]+$/.test(t));
      if (tag) f = clamp(parseFloat(tag.slice(2)) || 0, 0, 1e6);
    }
    if (f == null) f = 0; // a word Datamuse doesn't know is a rare word
    bput("dm", n, f);
    return f;
  }
  // Wikipedia REST summary: the first sentence + the article link.
  async function summary(title) {
    title = cleanText(title, 200); if (!title) return null;
    const c = bget("wp", title); if (c !== undefined) return c;
    if (Date.now() < SIDE.wp) return null;
    let json;
    try { json = await getJSON("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(title.replace(/ /g, "_")), 6000); }
    catch (e) { if (e && e.code === 404) { bput("wp", title, null); return null; } sideDown("wp", e); throw e; }
    let out = null;
    if (json && typeof json === "object" && typeof json.extract === "string") {
      const ex = json.extract.replace(/\s+/g, " ").trim();
      const m = ex.match(/^.{20,260}?[.!?](?=\s|$)/);
      let u = json.content_urls && json.content_urls.desktop && typeof json.content_urls.desktop.page === "string" ? json.content_urls.desktop.page : "";
      if (!/^https:\/\/en\.wikipedia\.org\/wiki\/[^\s"'<>]+$/.test(u)) u = "https://en.wikipedia.org/wiki/" + encodeURIComponent(title.replace(/ /g, "_"));
      out = { x: (m ? m[0] : ex.slice(0, 220) + (ex.length > 220 ? "…" : "")).slice(0, 280), u };
    }
    bput("wp", title, out);
    return out;
  }

  // ---- Offline lists ----
  // Every answer on every built-in list (a typed word that is a real answer somewhere is never a typo).
  let ALL_KEYS = null;
  function allKeys() { if (!ALL_KEYS) { ALL_KEYS = new Set(); PROMPTS.forEach((p) => p.lmap.forEach((e, k) => ALL_KEYS.add(k))); } return ALL_KEYS; }
  function listLookup(p, answer) {
    if (!p || !p.lmap || !p.lmap.size) return null;
    const vs = variants(norm(answer)).map((v) => v.replace(/['\s]/g, ""));
    for (const k of vs) if (p.lmap.has(k)) return Object.assign({ k }, p.lmap.get(k));
    // Typo tolerance is narrow on purpose: real, different words must not pass ("bagel" is not
    // "bael", "tiger" is not "Niger"). Only 6+ letters, same first letter, letters only, never for
    // rare or trap entries, and never when the typed word is itself an answer on any built-in list.
    const k0 = vs[0]; if (!k0 || k0.length < 6 || /[+#\d]/.test(k0)) return null;
    if (vs.some((v) => allKeys().has(v))) return null;
    const maxD = k0.length >= 9 ? 2 : 1;
    let best = null, bd = 99;
    p.lmap.forEach((ent, lk) => {
      if ((ent.t !== "c" && ent.t !== "u") || lk.length < 5 || lk[0] !== k0[0] || /[+#\d]/.test(lk) || Math.abs(lk.length - k0.length) > maxD) return;
      const d = lev(k0, lk, maxD); if (d <= maxD && d < bd) { bd = d; best = Object.assign({ k: lk, fuzzy: true }, ent); }
    });
    return best;
  }

  // ---- Prompt lookup (built-in or custom) ----
  function customPrompts() { const out = []; store().packs.forEach((pk) => (pk.prompts || []).forEach((cp) => out.push(customToPrompt(cp, pk)))); return out; }
  function customToPrompt(cp, pk) {
    const p = { id: cp.id, pack: pk ? pk.id : "", text: cp.text, noun: nounOf(cp.text), custom: true, cls: cp.cls || [], _map: null, _list: cp.list || [] };
    p.w = p.cls.length ? customWhere(p.cls.map((c) => c.id)) : null;
    Object.defineProperty(p, "lmap", { get() {
      if (!this._map) { const m = new Map(); this._list.forEach((e) => { const alts = String(e.a || "").split("|"); const ent = { d: titleCase(alts[0]), t: e.c ? "c" : "u" }; alts.forEach((a) => { const k = keyOf(a); if (k && !m.has(k)) m.set(k, ent); }); }); this._map = m; }
      return this._map;
    } });
    return p;
  }
  function nounOf(text) {
    const t = cleanText(text, 80).replace(/[?.!]+$/, "");
    const m = /^(?:name|list|give me|say)\s+(.+)$/i.exec(t);
    let n = m ? m[1] : t;
    if (!/^(a|an|the|some|one|any|something|someone|anything|\d+)\s/i.test(n)) n = "a " + n;
    return n.charAt(0).toLowerCase() + n.slice(1);
  }
  function promptById(id) {
    if (PROMPT_BY_ID.has(id)) return PROMPT_BY_ID.get(id);
    for (const pk of store().packs) for (const cp of pk.prompts || []) if (cp.id === id) return customToPrompt(cp, pk);
    return null;
  }

  // ---- Device answer counts (how often players on this device gave an answer) ----
  function devCount(pid, k) { const m = store().counts[pid]; return m && typeof m[k] === "number" ? m[k] : 0; }
  function bumpCount(pid, k) {
    const c = store().counts; const m = c[pid] && typeof c[pid] === "object" ? c[pid] : (c[pid] = {});
    m[k] = (m[k] || 0) + 1;
    const keys = Object.keys(m); if (keys.length > LIMITS.countsPerPrompt) { keys.sort((a, b) => m[a] - m[b]); delete m[keys[0]]; }
    save();
  }

  // ---- Rarity + tier ----
  function score(p, res) {
    const n = devCount(p.id, res.qid || res.k); // the same Wikidata item counts once, however it's spelled
    const rs = res.sl != null ? clamp(1 - Math.log(1 + res.sl) / Math.log(250), 0, 1) : null;
    const rf = res.f != null ? clamp(1 - (Math.log10(res.f + 0.001) + 1) / 3.7, 0, 1) : null;
    let R = rs != null && rf != null ? 0.6 * rs + 0.4 * rf : rs != null ? rs : rf;
    const lt = res.listTier;
    const listR = { c: 0.1, u: 0.4, r: 0.85 }[lt];
    // A listed answer always scores from its list tier, so the same answer earns the same points whether
    // Wikidata replied in time, was slow or was offline (online signals only rate answers not on the list).
    if (listR != null) R = listR;
    else if (R == null) R = 0.5;
    if (res.fuzzy) R = Math.min(R, 0.3); // a close spelling scores Solid at most
    const base = R;
    R = clamp(R - 0.07 * Math.min(n, 6), 0, 1);
    const trap = lt === "t" || (n >= 3 && base >= 0.55);
    const tier = trap ? "trap" : tierFor(R);
    const T = TIERS[tier];
    const note = trap ? (TRAP_NOTES[p.id + ":" + norm(res.answer)] || (lt === "t" ? null : "You've picked this one here " + plural(n, "time") + " already.")) : null;
    const line = note || T.lines[hashStr(res.k + p.id) % T.lines.length];
    return Object.assign(res, { R: Math.round(R * 100) / 100, tier, tierName: T.name, pts: T.pts, trap, line, seen: n });
  }
  function whyOf(p, res) {
    if (res.src === "wikidata") {
      const label = res.label && keyOf(res.label) !== keyOf(res.answer) ? res.label : res.answer;
      return label + (res.desc ? ": " + res.desc : "") + ".";
    }
    if (res.fuzzy) return "Close enough to " + res.answer + " — a close spelling scores Solid at most.";
    return p.custom ? "On this prompt's answer list." : "On our answer list for this prompt.";
  }

  // The main check: is `answer` right for prompt `pid`, and how rare is it?
  // Resolves to { valid, answer, label, qid, sl, f, src, listTier, tier, tierName, pts, R, trap, line, why, offline, ... }.
  async function check(pid, answer, opts) {
    opts = opts || {};
    const p = typeof pid === "object" ? pid : promptById(pid);
    const raw = cleanText(answer, 80);
    const n = norm(raw);
    if (!p) return { valid: false, reason: "unknown-prompt", answer: raw };
    if (!n) return { valid: false, reason: "empty", answer: raw };
    if (n.length > 60) return { valid: false, reason: "too-long", answer: raw };
    const k = keyOf(n);
    let hit = listLookup(p, raw);
    const exact = hit && !hit.fuzzy;
    const mode = engineMode();
    const online = mode === "online" && !!p.w && !opts.offline;
    const ck = "v2|" + p.id + "|" + k + "|" + (p.custom ? hashStr(JSON.stringify(p.w)) : "b");
    let look = mem.get(ck) || bget("cache", ck);
    let failed = false, fromCache = !!look;
    let fP = null;
    if (mode === "online" && !opts.offline) fP = wordFreq(n).catch(() => null);
    if (!look && online) {
      const lp = withTimeout(sparqlLookup(p.w, raw), LOOK_MS + 1000).then((v) => { markUp(); mem.set(ck, v); bput("cache", ck, v); return v; });
      if (exact) {
        // A listed answer is right whatever happens online: wait briefly for the Wikidata details
        // (link, description), never longer. A slow lookup still finishes and fills the cache.
        lp.catch(() => {});
        look = await Promise.race([lp.catch(() => null), new Promise((res) => setTimeout(() => res(null), opts.wait != null ? opts.wait : 1500))]);
      } else {
        try { look = await lp; } catch (e) { failed = true; markDown(e); look = null; }
      }
    }
    // A close spelling never beats a definite online "no", and never matches a real everyday word.
    if (hit && hit.fuzzy && look && !look.found) hit = null;
    if (hit && hit.fuzzy && fP) { let f = null; try { f = await withTimeout(fP, 2500); } catch (e) {} if (f != null && f >= 0.5) hit = null; }
    const res = { answer: displayOf(p, raw, hit, look, k), k, valid: false, offline: !online || failed, cached: fromCache, f: null };
    if (look && look.found) {
      Object.assign(res, { valid: true, src: "wikidata", qid: look.qid, label: look.label, desc: look.desc, sl: look.sl, title: look.title, listTier: exact ? hit.t : null });
    } else if (hit) {
      Object.assign(res, { valid: true, src: p.custom ? "custom-list" : "list", listTier: hit.t, fuzzy: !!hit.fuzzy });
      if (hit.fuzzy) res.k = hit.k;
    } else if (failed) {
      res.reason = "unchecked";
    } else if (p.custom && !p.lmap.size && !online) {
      res.reason = "needs-online"; // only Wikidata can check this prompt, and it's off
    } else {
      res.reason = !online && p.w ? "unlisted" : "wrong";
    }
    if (res.valid && fP && !res.fuzzy) { try { res.f = await withTimeout(fP, 2500); } catch (e) { res.f = null; } }
    if (!res.valid) return res;
    score(p, res);
    res.why = whyOf(p, res);
    return res;
  }

  // Search Wikidata for a category to check custom prompts against.
  async function lookupClass(text) {
    const a = cleanForSearch(text); if (!a) return [];
    const q = "SELECT DISTINCT ?item ?itemLabel ?itemDescription ?ord ?isClass ?hasInst ?isTaxon WHERE {\n" +
      ' SERVICE wikibase:mwapi { bd:serviceParam wikibase:api "EntitySearch"; wikibase:endpoint "www.wikidata.org"; mwapi:search ' + sparqlStr(a) + '; mwapi:language "en"; mwapi:limit "12". ?item wikibase:apiOutputItem mwapi:item. ?ord wikibase:apiOrdinal true. }\n' +
      " BIND(EXISTS { ?item wdt:P279 ?sup } AS ?isClass)\n BIND(EXISTS { ?x wdt:P31 ?item } AS ?hasInst)\n BIND(EXISTS { ?item wdt:P171 ?par } AS ?isTaxon)\n" +
      ' SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }\n} ORDER BY ?ord LIMIT 12';
    const json = await getJSON(sparqlURL(q), 15000); // an editor action, not timed play: allow a slow endpoint more time
    if (!json || !json.results || !Array.isArray(json.results.bindings)) throw Object.assign(new Error("malformed JSON"), { code: "json" });
    const seen = new Set();
    return json.results.bindings.map((b) => {
      const v = (k) => (b && b[k] && typeof b[k].value === "string" ? b[k].value : "");
      const id = (v("item").match(/\/(Q\d+)$/) || [])[1] || "";
      return { id, label: cleanText(v("itemLabel"), 80), desc: cleanText(v("itemDescription"), 160), cls: v("isClass") === "true" || v("hasInst") === "true" || v("isTaxon") === "true", ord: parseInt(v("ord"), 10) || 0 };
    }).filter((r) => QID.test(r.id) && !seen.has(r.id) && seen.add(r.id)).sort((x, y) => (y.cls - x.cls) || (x.ord - y.ord)).slice(0, 8);
  }
  // A few well-known members of a class (for the "Show examples" preview).
  // One request per class at a time, and answers are kept, so repeated taps can't pile up (or earn a 429).
  const EX = new Map();
  function classExamples(qid) {
    if (!QID.test(qid)) return Promise.resolve([]);
    if (EX.has(qid)) return EX.get(qid);
    // The optimizer must not reorder this: with the sitelinks join hoisted it scans every item.
    const q = "SELECT ?x ?xLabel ?sl WHERE {\n hint:Query hint:optimizer \"None\" .\n" +
      " { SELECT DISTINCT ?x WHERE { { ?x wdt:P31 wd:" + qid + " } UNION { ?x wdt:P279 wd:" + qid + " } UNION { ?x wdt:P171 wd:" + qid + " } UNION { ?x wdt:P106 wd:" + qid + " } } LIMIT 80 }\n" +
      ' ?x wikibase:sitelinks ?sl .\n SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }\n} ORDER BY DESC(?sl) LIMIT 6';
    const pr = getJSON(sparqlURL(q), 15000).then((json) => {
      if (!json || !json.results || !Array.isArray(json.results.bindings)) throw Object.assign(new Error("malformed JSON"), { code: "json" });
      return json.results.bindings.map((b) => cleanText(b && b.xLabel && b.xLabel.value, 60)).filter((s) => s && !/^Q\d+$/.test(s));
    });
    EX.set(qid, pr);
    pr.catch(() => setTimeout(() => { if (EX.get(qid) === pr) EX.delete(qid); }, 20000)); // after a failure, allow a retry in 20 s
    return pr;
  }

  // =====================================================================
  //  Icons (inline SVG — never emoji)
  // =====================================================================
  const IC = {
    back: '<path d="M15 5l-7 7 7 7"/>',
    home: '<path d="M3.5 11L12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    infinity: '<path d="M12 12c-2-2.6-3.6-3.9-5.4-3.9a3.9 3.9 0 0 0 0 7.8c1.8 0 3.4-1.3 5.4-3.9zm0 0c2 2.6 3.6 3.9 5.4 3.9a3.9 3.9 0 0 0 0-7.8c-1.8 0-3.4 1.3-5.4 3.9z"/>',
    archive: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4.5V8h3.5"/><path d="M12 8v4.5l3 2"/>',
    packs: '<path d="M12 3.5l8.5 4.5L12 12.5 3.5 8z"/><path d="M3.5 12L12 16.5 20.5 12"/><path d="M3.5 16L12 20.5 20.5 16"/>',
    pencil: '<path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5z"/><path d="M13.5 7l3 3"/>',
    stats: '<path d="M5 20v-7M10.5 20V5M16 20v-10M3 20.5h18"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1.1.9-1.1 1.6v.5"/><circle cx="12" cy="16.8" r=".7" fill="currentColor"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    skip: '<path d="M6 5.5l8 6.5-8 6.5zM17.5 5.5v13"/>',
    arrow: '<path d="M5 12h13M13 6l6 6-6 6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="1.6"/><path d="M16 8V5.6A1.6 1.6 0 0 0 14.4 4H5.6A1.6 1.6 0 0 0 4 5.6v8.8A1.6 1.6 0 0 0 5.6 16H8"/>',
    share: '<path d="M12 15V4M8 7.5L12 3.6l4 3.9"/><path d="M6.5 11H5.6a.9.9 0 0 0-.9.9v7.6c0 .5.4.9.9.9h12.8c.5 0 .9-.4.9-.9v-7.6a.9.9 0 0 0-.9-.9h-.9"/>',
    sparkle: '<path d="M12 3c.8 4.6 2.4 6.2 7 7-4.6.8-6.2 2.4-7 7-.8-4.6-2.4-6.2-7-7 4.6-.8 6.2-2.4 7-7z"/>',
    flame: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.1 0-3.6 3-5.4 3.8-9.4 2.6 1.7 3.6 4 3.4 6.2 1-.6 1.8-1.8 2-3.1 2 1.7 3.8 4 3.8 6.6 0 3.4-2.6 5.8-6.5 5.8z"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H4.5v1.5A3 3 0 0 0 8 10.4M16 6h3.5v1.5a3 3 0 0 1-3.5 2.9"/><path d="M12 13v3.5M8.5 20h7M10 16.5h4l.5 3.5h-5z"/>',
    cloud: '<path d="M7 18.5h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.1 9.6 4.5 4.5 0 0 0 7 18.5z"/>',
    cloudOff: '<path d="M7 18.5h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.1 9.6 4.5 4.5 0 0 0 7 18.5z"/><path d="M4 4l16 16"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.6h5V7M6.5 7l1 13h9l1-13"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 13.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5.5"/>',
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v4.5h-4.5"/>',
    volume: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    timer: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>',
    star: '<path d="M12 3.8l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L12 16.4l-5.1 2.8 1.1-5.6-4.2-3.9 5.7-.7z"/>',
    food: '<path d="M7 3v8M4.8 3v5a2.2 2.2 0 0 0 4.4 0V3M7 11v10M17 21V3c-2.2 1.2-3.5 3.6-3.5 7v3h3.5"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.4 3.6 5.3 3.6 8.5s-1.1 6.1-3.6 8.5c-2.5-2.4-3.6-5.3-3.6-8.5S9.5 5.9 12 3.5z"/>',
    mountain: '<path d="M2.5 19.5l7-11 4 6 2.5-3.5 5.5 8.5z"/><path d="M7.7 11.3l1.8 1.4 1.6-1.6"/>',
    atom: '<circle cx="12" cy="12" r="1.5" fill="currentColor"/><ellipse cx="12" cy="12" rx="9" ry="3.6"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(120 12 12)"/>',
    paw: '<circle cx="6.8" cy="10" r="1.7"/><circle cx="10" cy="6.3" r="1.7"/><circle cx="14" cy="6.3" r="1.7"/><circle cx="17.2" cy="10" r="1.7"/><path d="M12 11.5c-2.8 0-5.6 4-5.6 6.2 0 1.6 1.3 2.5 2.8 2.5 1.1 0 1.8-.6 2.8-.6s1.7.6 2.8.6c1.5 0 2.8-.9 2.8-2.5 0-2.2-2.8-6.2-5.6-6.2z"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="8.5" cy="8.5" r="1.1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.1" fill="currentColor"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.1" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.1" fill="currentColor"/>',
    palette: '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.3 0 2-.8 2-1.8 0-1.3-1-1.6-1-2.8 0-1 .8-1.7 1.9-1.7h2.2c2 0 3.4-1.5 3.4-3.6C20.5 6.6 16.7 3.5 12 3.5z"/><circle cx="7.8" cy="11" r="1.2" fill="currentColor"/><circle cx="10.5" cy="7.3" r="1.2" fill="currentColor"/><circle cx="15" cy="7.6" r="1.2" fill="currentColor"/>',
    chip: '<rect x="6.5" y="6.5" width="11" height="11" rx="1.8"/><path d="M9.5 3v3.5M14.5 3v3.5M9.5 17.5V21M14.5 17.5V21M3 9.5h3.5M3 14.5h3.5M17.5 9.5H21M17.5 14.5H21"/>',
    tag: '<path d="M3.5 12.3V4.5a1 1 0 0 1 1-1h7.8l8.2 8.2a1.4 1.4 0 0 1 0 2l-6.8 6.8a1.4 1.4 0 0 1-2 0z"/><circle cx="8" cy="8" r="1.5"/>',
    list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.8" cy="6.5" r="1" fill="currentColor"/><circle cx="4.8" cy="12" r="1" fill="currentColor"/><circle cx="4.8" cy="17.5" r="1" fill="currentColor"/>',
  };
  const ic = (n, s, cls) => '<svg class="or-ic' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (IC[n] || "") + "</svg>";
  // The app mark (same artwork as assets/oddlyright.svg, simplified for small sizes).
  const MARK = (s) => '<svg class="or-mark" viewBox="0 0 64 64" width="' + (s || 28) + '" height="' + (s || 28) + '" aria-hidden="true" focusable="false"><defs><linearGradient id="orMkG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9a5cff"/><stop offset=".55" stop-color="#5b5cf6"/><stop offset="1" stop-color="#1f8bff"/></linearGradient></defs><rect x="2" y="2" width="60" height="60" rx="15" fill="url(#orMkG)"/><path d="M16 16.5h28a7.5 7.5 0 0 1 7.5 7.5v13.5a7.5 7.5 0 0 1-7.5 7.5H29.5l-8.3 6.8c-1.2 1-3-.1-2.7-1.6l1.1-5.2H16a7.5 7.5 0 0 1-7.5-7.5V24a7.5 7.5 0 0 1 7.5-7.5z" fill="#fff"/><path d="M21.8 31l5.8 5.8 11.8-12.3" fill="none" stroke="#5b5cf6" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M51 5.5c.9 4.9 2.6 6.6 7.5 7.5-4.9.9-6.6 2.6-7.5 7.5-.9-4.9-2.6-6.6-7.5-7.5 4.9-.9 6.6-2.6 7.5-7.5z" fill="#ffd34d" stroke="#fff" stroke-width="1"/></svg>';

  // =====================================================================
  //  Sound (tiny WebAudio blips; respects the sim's master volume; only after a gesture)
  // =====================================================================
  let AC = null;
  function unlockAudio() {
    if (!settings().sound) return;
    try {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      if (!AC) AC = new C();
      if (AC.state === "suspended" && AC.resume) { const r = AC.resume(); if (r && r.catch) r.catch(() => {}); }
    } catch (e) { AC = null; }
  }
  function sysVol() { try { const q = S().appData && S().appData.quickSettings; const v = q && typeof q.volume === "number" ? q.volume : 55; return clamp(v, 0, 100) / 100; } catch (e) { return 0.55; } }
  function blip(notes, o) {
    if (!AC || !settings().sound || AC.state !== "running") return;
    const v = sysVol() * 0.18; if (v <= 0.001) return;
    try {
      const t0 = AC.currentTime + 0.01;
      notes.forEach((f, i) => {
        const osc = AC.createOscillator(), g = AC.createGain();
        osc.type = o.type || "sine"; osc.frequency.value = f;
        const st = t0 + i * (o.gap || 0.08), d = o.dur || 0.14;
        g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(v, st + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, st + d);
        osc.connect(g); g.connect(AC.destination); osc.start(st); osc.stop(st + d + 0.03);
      });
    } catch (e) {}
  }
  const SFX = {
    good: (lvl) => blip([523, 659, 784, 1047, 1319].slice(0, 2 + clamp(lvl, 0, 3)), { gap: 0.075, dur: 0.17, type: "triangle" }),
    trap: () => blip([659, 622], { gap: 0.1, dur: 0.16, type: "triangle" }),
    bad: () => blip([233, 196], { gap: 0.09, dur: 0.12 }),
    tick: () => blip([988], { dur: 0.035 }),
    go: () => blip([784], { dur: 0.08, type: "triangle" }),
    time: () => blip([392, 311], { gap: 0.13, dur: 0.2 }),
    done: () => blip([392, 523, 659, 784], { gap: 0.1, dur: 0.22, type: "triangle" }),
  };

  // =====================================================================
  //  Rounds
  // =====================================================================
  const ROUND_LEN = 7, SECS = 25;
  function dailyPrompts(dk) {
    const rnd = mulberry32(hashStr("oddly-right-daily|" + dk));
    return shuffle(PACKS.map((p) => p.id), rnd).slice(0, ROUND_LEN).map((pid) => { const ps = PROMPTS.filter((p) => p.pack === pid); return ps[Math.floor(rnd() * ps.length)]; });
  }
  let recentIds = [];
  function pickPrompts(pool, n) {
    const fresh = shuffle(pool.filter((p) => recentIds.indexOf(p.id) < 0)), stale = shuffle(pool.filter((p) => recentIds.indexOf(p.id) >= 0));
    const order = fresh.concat(stale), out = [], packsUsed = new Set();
    order.forEach((p) => { if (out.length < n && !packsUsed.has(p.pack)) { out.push(p); packsUsed.add(p.pack); } });
    order.forEach((p) => { if (out.length < n && out.indexOf(p) < 0) out.push(p); });
    recentIds = recentIds.concat(out.map((p) => p.id)).slice(-30);
    return shuffle(out);
  }
  function unlLeft() {
    if (entitled()) return Infinity;
    const u = store().unlUse, t = todayKey();
    return Math.max(0, 3 - (u.d === t ? u.n || 0 : 0));
  }
  function useUnl() { const u = store().unlUse, t = todayKey(); if (u.d !== t) { u.d = t; u.n = 0; } u.n = (u.n || 0) + 1; save(true); }
  function archiveDays() { const out = [], t = todayKey(); for (let d = addDays(t, -1); dayNum(d) >= 1 && out.length < 400; d = addDays(d, -1)) out.push(d); return out; }
  const archiveFree = (dk) => { const t = todayKey(); return dkUTC(dk) >= dkUTC(addDays(t, -3)) && dkUTC(dk) < dkUTC(t); };
  function streakNow() {
    const dd = store().daily; let d = todayKey(); if (!dd[d]) d = addDays(d, -1);
    let n = 0; while (dd[d] && n < 4000) { n++; d = addDays(d, -1); } return n;
  }
  const FREE_CUSTOM = { packs: 1, prompts: 5 };
  const MAX_CUSTOM = { packs: 40, prompts: 60, list: 300 };

  // ---- Share codes for custom packs (untrusted on import: validated + sanitised) ----
  function b64e(str) { const bytes = new TextEncoder().encode(str); let bin = ""; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]); return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function b64d(s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; const bin = atob(s); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  function exportPack(pk) {
    const data = { v: 1, n: pk.name, p: (pk.prompts || []).map((cp) => ({ t: cp.text, c: (cp.cls || []).map((c) => [c.id, c.label]), l: (cp.list || []).map((e) => (e.c ? [e.a, 1] : [e.a])) })) };
    return "ODDLY1-" + b64e(JSON.stringify(data));
  }
  function sanitizePack(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("That code doesn't contain a pack.");
    const name = cleanText(typeof data.n === "string" ? data.n : "", 40) || "Imported pack";
    if (!Array.isArray(data.p)) throw new Error("That pack has no prompts.");
    const prompts = [];
    data.p.slice(0, MAX_CUSTOM.prompts).forEach((q) => {
      if (!q || typeof q !== "object" || Array.isArray(q)) return;
      const text = cleanText(typeof q.t === "string" ? q.t : "", 80); if (!text) return;
      const cls = (Array.isArray(q.c) ? q.c : []).slice(0, 3).map((c) => (Array.isArray(c) && typeof c[0] === "string" && QID.test(c[0]) ? { id: c[0], label: cleanText(typeof c[1] === "string" ? c[1] : c[0], 60) || c[0] } : null)).filter(Boolean);
      const seen = new Set();
      const list = (Array.isArray(q.l) ? q.l : []).slice(0, MAX_CUSTOM.list).map((e) => { const a = cleanText(Array.isArray(e) && typeof e[0] === "string" ? e[0] : typeof e === "string" ? e : "", 60); if (!a || seen.has(keyOf(a))) return null; seen.add(keyOf(a)); return { a, c: !!(Array.isArray(e) && e[1] === 1) }; }).filter((e) => e && keyOf(e.a));
      if (!cls.length && !list.length) return;
      prompts.push({ id: "c_" + uid(), text, cls, list });
    });
    if (!prompts.length) throw new Error("None of the prompts in that code could be used.");
    return { id: "p_" + uid(), name, prompts };
  }
  // Big enough for the largest pack the editor allows (60 prompts x 300 answers of up to 60 characters).
  const CODE_MAX = 2500000;
  function importCode(text) {
    const s = String(text || "");
    if (s.length > CODE_MAX + 2000) throw new Error("That's too long to be a pack code.");
    const m = /ODDLY1-([A-Za-z0-9_-]{8,})/.exec(s);
    if (!m) throw new Error("Couldn't find a pack code. Codes start with ODDLY1-.");
    if (m[1].length > CODE_MAX) throw new Error("That's too long to be a pack code.");
    let json, data;
    try { json = b64d(m[1]); } catch (e) { throw new Error("That code is damaged."); }
    try { data = JSON.parse(json); } catch (e) { throw new Error("That code is damaged."); }
    return sanitizePack(data);
  }
  function parseListText(t) {
    const seen = new Set();
    return String(t || "").split(/\r?\n/).slice(0, MAX_CUSTOM.list * 2).map((line) => {
      let a = cleanText(line, 64), c = false;
      if (/^\*/.test(a)) { c = true; a = a.replace(/^\*+\s*/, ""); }
      a = a.slice(0, 60);
      const k = keyOf(a); if (!a || !k || seen.has(k)) return null; seen.add(k); return { a, c };
    }).filter(Boolean).slice(0, MAX_CUSTOM.list);
  }
  const listToText = (list) => (list || []).map((e) => (e.c ? "* " : "") + e.a).join("\n");

  // ---- Share text ----
  function shareText(round, total) {
    const head = round.mode === "daily" ? "Oddly Right · Daily #" + dayNum(round.date) + " · " + fmtDay(round.date)
      : round.mode === "archive" ? "Oddly Right · Daily #" + dayNum(round.date) + " (archive)"
      : "Oddly Right · " + round.title;
    const lines = round.results.map((r, i) => {
      const lvl = r.tier ? TIERS[r.tier].lvl : 0;
      const bar = r.tier ? "▰".repeat(lvl) + "▱".repeat(5 - lvl) : "·····";
      return (i + 1) + " " + bar + " " + (r.tier ? TIERS[r.tier].name + " +" + r.pts : r.timeout ? "Time's up" : "Skipped");
    });
    return head + "\n" + total + " points\n" + lines.join("\n");
  }
  async function copyText(t) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(t); return true; } } catch (e) {}
    try { const ta = document.createElement("textarea"); ta.value = t; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0"; document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok; } catch (e) { return false; }
  }

  // =====================================================================
  //  The window
  // =====================================================================
  let inst = null, lastDebug = null;
  function ensureCss() {
    if (document.querySelector('link[href*="css/oddlyright.css"]')) return;
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "css/oddlyright.css"; document.head.appendChild(l);
  }
  const SPIN = '<span class="or-spin" aria-hidden="true"></span>';
  const packById = (id) => PACKS.find((p) => p.id === id);

  function open() {
    if (inst && inst.win.isConnected) { inst.focus(); return inst.api; }
    ensureCss();
    const coarse = !!(window.matchMedia && matchMedia("(pointer: coarse)").matches);
    const W = Math.max(340, Math.min(1000, innerWidth - 24)), H = Math.max(420, Math.min(740, innerHeight - 90));
    const ref = WM.createWindow({ title: "Oddly Right", icon: Icon.mini("oddlyright", "Oddly Right"), width: W, height: H, appId: "oddlyright", onClose: () => cleanup() });
    const body = ref.body, win = ref.win || body.closest(".win");
    win.classList.add("or-win"); body.classList.add("or-host");
    const maximize = () => { try { if (win.classList.contains("maximized")) return; const mx = win.querySelector(".win-controls .max"); if (mx && !mx.disabled) mx.click(); } catch (e) {} };
    if (coarse || innerWidth < 900) maximize();

    body.innerHTML = `<div class="or-app" tabindex="-1">
      <header class="or-top">
        <button class="or-iconbtn or-back" type="button" aria-label="Back" hidden>${ic("back", 20)}</button>
        <div class="or-brand">${MARK(26)}<span class="or-brand-t">Oddly Right</span></div>
        <span class="or-grow"></span>
        <button class="or-chip or-engine" type="button"></button>
        <button class="or-unl-btn" type="button"></button>
        <button class="or-iconbtn or-gear" type="button" aria-label="Settings" title="Settings">${ic("gear", 20)}</button>
      </header>
      <main class="or-main"></main>
      <div class="or-toast" role="status" aria-live="polite"></div>
    </div>`;
    const root = body.querySelector(".or-app"), main = root.querySelector(".or-main");
    const backBtn = root.querySelector(".or-back"), chip = root.querySelector(".or-engine"), unlBtn = root.querySelector(".or-unl-btn"), toastEl = root.querySelector(".or-toast");
    let closed = false, screen = "home", screenArg = null, screenTimer = 0, toastTimer = 0, sheetEl = null, sheetReturn = null, sheetSeq = 0;
    const timers = new Set();
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); if (!closed) fn(); }, ms); timers.add(t); return t; };

    // ---------- top bar ----------
    function paintTop() {
      if (closed) return;
      const m = engineMode(), narrow = root.clientWidth < 560, playing = screen === "play";
      // Online is the normal state: just an icon. Offline gets a label. During play the chip is
      // only shown when offline, and it can't open anything (no sheet over a running clock).
      chip.className = "or-chip or-engine " + (m === "online" ? "or-on or-icononly" : "or-off");
      chip.innerHTML = ic(m === "online" ? "cloud" : "cloudOff", 18) + (m === "online" ? "" : "<span>" + (narrow || playing ? "Offline" : m === "off-setting" ? "Offline mode" : "Offline for now") + "</span>");
      chip.setAttribute("aria-label", m === "online" ? "Answer engine: online" : "Answer engine: offline, using built-in answers");
      chip.title = m === "online" ? "Answers are checked online" : "Answers are checked against built-in lists";
      chip.hidden = playing && m === "online"; chip.disabled = playing;
      unlBtn.hidden = playing;
      const own = entitled();
      unlBtn.className = "or-unl-btn" + (own ? " or-owned" : "");
      unlBtn.innerHTML = own ? ic("sparkle", 16) + "<span>Unlimited</span>" : ic("sparkle", 16) + "<span>" + (narrow ? "Unlimited" : "Get Unlimited") + "</span>";
      unlBtn.setAttribute("aria-label", own ? "Unlimited is active" : "Get Oddly Right Unlimited");
    }
    const onEngine = () => paintTop();
    ENG.listeners.add(onEngine);
    chip.onclick = () => engineSheet();
    unlBtn.onclick = () => (entitled() ? go("settings") : upsell());
    backBtn.onclick = () => back();
    root.querySelector(".or-gear").onclick = () => { if (screen === "play") confirmLeave(() => go("settings")); else if (screen === "promptedit" && editorDirty()) confirmSheet({ title: "Discard changes?", body: "Your changes to this prompt won't be saved.", ok: "Discard", danger: true, onOk: () => go("settings") }); else go("settings"); };

    function toast(msg) {
      toastEl.textContent = msg; toastEl.classList.add("or-show");
      clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove("or-show"), 2600);
    }

    // ---------- navigation ----------
    const SCREENS = {};
    function go(name, arg) {
      if (closed) return;
      closeSheet();
      clearInterval(screenTimer); screenTimer = 0;
      if (screen === "play" && name !== "play") stopPlay();
      screen = name; screenArg = arg;
      root.dataset.screen = name;
      backBtn.hidden = name === "home";
      main.scrollTop = 0;
      main.innerHTML = "";
      (SCREENS[name] || SCREENS.home)(arg);
      paintTop();
    }
    function back() {
      if (sheetEl) return closeSheet();
      if (screen === "play") return confirmLeave(() => go("home"));
      if (screen === "promptedit" && editorDirty()) return confirmSheet({ title: "Discard changes?", body: "Your changes to this prompt won't be saved.", ok: "Discard", danger: true, onOk: () => go("packedit", screenArg.pack) });
      if (screen === "promptedit") return go("packedit", screenArg.pack);
      if (screen === "packedit") return go("make");
      go("home");
    }

    // ---------- sheets ----------
    function sheet(html, onMount, cls) {
      const prev = sheetEl ? sheetReturn : document.activeElement;
      closeSheet(true);
      const m = el('<div class="or-sheet-mask"><div class="or-sheet' + (cls ? " " + cls : "") + '" role="dialog" aria-modal="true" tabindex="-1">' + html + "</div></div>");
      m.addEventListener("click", (e) => { if (e.target === m) closeSheet(); });
      root.appendChild(m); sheetEl = m; sheetReturn = prev;
      const sh = m.querySelector(".or-sheet");
      const t = sh.querySelector(".or-sh-t");
      if (t) { t.id = "or-sh-t-" + ++sheetSeq; sh.setAttribute("aria-labelledby", t.id); } else sh.setAttribute("aria-label", "Oddly Right");
      sh.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => closeSheet()));
      if (onMount) onMount(sh);
      // Move focus into the dialog. On touch, focus the dialog itself so no keyboard pops up.
      const f = !coarse && (sh.querySelector("[data-autofocus]") || sh.querySelector("button"));
      try { (f || sh).focus({ preventScroll: true }); } catch (e) {}
      return sh;
    }
    function closeSheet(replacing) {
      if (!sheetEl) return;
      sheetEl.remove(); sheetEl = null;
      const r = sheetReturn; sheetReturn = null;
      if (replacing || closed || !r || !r.isConnected || !root.contains(r)) return;
      if (coarse && /^(INPUT|TEXTAREA)$/.test(r.tagName)) return; // don't pop the iPad keyboard back up
      try { r.focus({ preventScroll: true }); } catch (e) {}
    }
    function confirmSheet(o) {
      sheet(`<h2 class="or-sh-t">${esc(o.title)}</h2><p class="or-sh-p">${esc(o.body)}</p>
        <div class="or-sh-actions"><button class="or-btn ${o.danger ? "or-danger" : "or-primary"} or-ok" type="button" data-autofocus>${esc(o.ok || "OK")}</button><button class="or-btn or-ghost" type="button" data-close>${esc(o.cancel || "Cancel")}</button></div>`,
      (sh) => { sh.querySelector(".or-ok").onclick = () => { closeSheet(); o.onOk(); }; });
    }

    // ---------- Unlimited purchase ----------
    function balance() { const b = S().bank; return b && typeof b.balance === "number" && isFinite(b.balance) ? b.balance : 0; }
    // A hard limit that Unlimited can't lift (shown instead of the upsell to Unlimited owners).
    function limitMsg(msg) { toast(msg); }
    function upsell(reason) {
      if (entitled()) { toast("Unlimited is already on."); return; }
      sheet(`<div class="or-sh-hero">${MARK(48)}<div><h2 class="or-sh-t">Oddly Right Unlimited</h2><p class="or-sh-p">${esc(reason || "Play as much as you like, whenever you like.")}</p></div></div>
        <ul class="or-benefits">
          <li>${ic("check", 18)}<span>Endless Unlimited rounds <em>(free: 3 a day)</em></span></li>
          <li>${ic("check", 18)}<span>Every past Daily in the Archive <em>(free: last 3 days)</em></span></li>
          <li>${ic("check", 18)}<span>All ${PACKS.length} themed packs <em>(free: ${FREE_PACKS})</em></span></li>
          <li>${ic("check", 18)}<span>Unlimited custom packs and prompts <em>(free: 1 pack, 5 prompts)</em></span></li>
          <li>${ic("check", 18)}<span>Replay today's Daily</span></li>
        </ul>
        <div class="or-price"><b>$${PRICE.toFixed(2)}</b><span>one time</span></div>
        <p class="or-fine">Pretend purchase — nothing is charged. It comes out of your pretend Forge Bank balance (<span class="or-bal">$${balance().toFixed(2)}</span>).</p>
        <p class="or-sh-msg" role="alert"></p>
        <div class="or-sh-actions"><button class="or-btn or-primary or-buy" type="button" data-autofocus>${ic("sparkle", 18)} Get Unlimited</button><button class="or-btn or-restore" type="button">${ic("refresh", 18)} Restore purchase</button><button class="or-btn or-ghost" type="button" data-close>Not now</button></div>`,
      (sh) => {
        const msg = sh.querySelector(".or-sh-msg");
        sh.querySelector(".or-buy").onclick = () => { const bl = sh.querySelector(".or-bal"); if (bl) bl.textContent = "$" + balance().toFixed(2); buy(msg); };
        sh.querySelector(".or-restore").onclick = () => { if (restorePurchase()) { closeSheet(); toast("Purchase restored. Unlimited is on."); refresh(); } else msg.textContent = "No Oddly Right Unlimited purchase was found in your Forge Bank history."; };
      }, "or-upsell");
    }
    function buy(msgEl) {
      if (entitled()) { closeSheet(); toast("Unlimited is already on."); return; }
      if (balance() < PRICE) {
        if (msgEl) msgEl.textContent = "Your pretend Forge Bank balance is $" + balance().toFixed(2) + ", which isn't enough for $" + PRICE.toFixed(2) + ". Add pretend money in the Bank, then try again.";
        return;
      }
      const done = () => {
        if (entitled()) return;
        if (balance() < PRICE) { if (!closed && msgEl) msgEl.textContent = "Your pretend Forge Bank balance isn't enough for $" + PRICE.toFixed(2) + "."; return; }
        const tx = State.addTransaction({ vendor: VENDOR, item: ITEM, amount: PRICE, refundable: true });
        store().unl.tx = tx; store().unl.at = Date.now(); save(true);
        try { if (window.Notify) Notify.show({ icon: Icon.mini("oddlyright", "Oddly Right"), title: "Oddly Right Unlimited", body: "Thanks! Unlimited is on. Pretend purchase — nothing was charged." }); } catch (e) {}
        if (closed) return;
        closeSheet(); toast("Unlimited is on. Enjoy!"); refresh();
      };
      if (window.Pay && typeof Pay.ensureCard === "function") Pay.ensureCard(done, { item: ITEM, amount: PRICE }); else done();
    }
    // Re-render the current screen (never rebuilds the play screen or an editor with unsaved input).
    function refresh() { paintTop(); if (screen !== "play" && screen !== "promptedit") go(screen, screenArg); }

    function engineSheet() {
      const m = engineMode();
      sheet(`<h2 class="or-sh-t">Answer engine</h2>
        <p class="or-sh-p">${m === "online" ? "Answers are checked online with Wikidata, and Wikipedia adds a short summary. Lookups are saved on this device, so repeats are instant." : m === "off-setting" ? "Offline mode is on: answers are checked against the built-in lists, with no network requests." : "Wikidata isn't answering right now" + (ENG.reason === "busy" ? " (too many requests)" : "") + ", so answers are checked against the built-in lists. It tries again on its own in a minute or two."}</p>
        <div class="or-seg" role="radiogroup" aria-label="Answer engine"><button type="button" role="radio" data-v="online" aria-checked="${settings().engine === "online"}">${ic("cloud", 16)} Online</button><button type="button" role="radio" data-v="offline" aria-checked="${settings().engine === "offline"}">${ic("cloudOff", 16)} Offline</button></div>
        <div class="or-sh-actions">${m === "off-fallback" ? `<button class="or-btn or-primary or-retry" type="button">${ic("refresh", 18)} Try online again</button>` : ""}<button class="or-btn or-ghost" type="button" data-close>Done</button></div>`,
      (sh) => {
        sh.querySelectorAll(".or-seg button").forEach((b) => (b.onclick = () => { settings().engine = b.dataset.v; save(true); ENG.down = 0; emitEngine(); paintTop(); engineSheet(); if (screen === "settings") go("settings"); }));
        const r = sh.querySelector(".or-retry"); if (r) r.onclick = () => { ENG.down = 0; emitEngine(); paintTop(); closeSheet(); toast("Trying the online engine again."); };
      });
    }

    // =================================================================
    //  Home
    // =================================================================
    SCREENS.home = function () {
      const dk = todayKey(), num = dayNum(dk), st = store(), done = st.daily[dk];
      const cur = st.cur && st.cur.mode === "daily" && st.cur.d === dk && !done ? st.cur : null;
      const own = entitled(), left = unlLeft(), streak = streakNow();
      const curNext = cur ? (cur.i | 0) + (cur.open === cur.i ? 1 : 0) : 0; // a prompt left open counts as skipped
      const tiles = [
        ["unlimited", "infinity", "Unlimited", own ? "Endless random rounds" : left + " of 3 free rounds left today", "#6d4aff"],
        ["packs", "packs", "Themed packs", PACKS.length + " packs · " + (own ? "all unlocked" : FREE_PACKS + " free"), "#ff7a45"],
        ["archive", "archive", "Archive", own ? "Every past Daily" : "Last 3 days free", "#0ea5a4"],
        ["make", "pencil", "Make your own", "Write prompts, build packs", "#db2777"],
        ["stats", "stats", "My stats", plural(st.stats.games, "game") + " · best " + st.stats.best, "#1f8bff"],
        ["how", "help", "How to play", "Rules and scoring", "#16a34a"],
      ];
      const preLaunch = num < 1;
      main.innerHTML = `<div class="or-wrap or-home">
        <section class="or-hero">
          <div class="or-hero-l">
            <div class="or-eyebrow">${ic("calendar", 16)}<span>${preLaunch ? "Daily" : "Daily #" + num} · ${fmtDay(dk)}</span></div>
            <h1 class="or-hero-t">${preLaunch ? "The first Daily is on its way" : done ? "Today's Daily is done" : cur ? "Pick up where you left off" : "Today's Daily"}</h1>
            <p class="or-hero-s">${preLaunch ? "Daily #1 arrives on " + fmtDay(LAUNCH) + "." : done ? "You scored <b>" + (done.s | 0) + "</b> points. A new Daily unlocks at midnight." : cur ? (curNext >= ROUND_LEN ? "All seven prompts are done. See your result." : "Prompt " + (curNext + 1) + " of " + ROUND_LEN + " is next.") : "Seven prompts, 25 seconds each. Every right answer scores — rarer ones score more."}</p>
            <div class="or-hero-acts"></div>
          </div>
          <div class="or-hero-r">
            <div class="or-streak" title="Days in a row with a finished Daily">${ic("flame", 22)}<b>${streak}</b><span>day streak</span></div>
            <div class="or-next">${done ? "Next Daily in <b class='or-left'>" + fmtLeft(untilMidnight()) + "</b>" : ""}</div>
          </div>
        </section>
        <div class="or-grid">${tiles.map((t) => `<button class="or-tile" type="button" data-go="${t[0]}" style="--or-tc:${t[4]}"><span class="or-tile-ic">${ic(t[1], 22)}</span><span class="or-tile-tx"><b>${t[2]}</b><span>${esc(t[3])}</span></span></button>`).join("")}</div>
        ${own ? "" : `<button class="or-promo" type="button">${ic("sparkle", 22)}<span><b>Oddly Right Unlimited</b><span>Endless rounds, the full Archive, every pack. $${PRICE.toFixed(2)} once — pretend money only.</span></span>${ic("arrow", 20)}</button>`}
      </div>`;
      const acts = main.querySelector(".or-hero-acts");
      if (!preLaunch) {
        if (!done) acts.appendChild(btn(cur ? "Resume Daily #" + num : "Play Daily #" + num, "play", "or-primary or-big", () => startDaily(false)));
        else {
          acts.appendChild(btn("Share result", "share", "or-primary", () => shareSheet(shareFromDaily(dk))));
          acts.appendChild(btn("Replay today's Daily", own ? "refresh" : "lock", "", () => startDaily(true)));
        }
      }
      main.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => {
        const g = b.dataset.go;
        if (g === "unlimited") startUnlimited(); else go(g);
      }));
      const promo = main.querySelector(".or-promo"); if (promo) promo.onclick = () => upsell();
      screenTimer = setInterval(() => {
        if (closed || screen !== "home") return;
        if (todayKey() !== dk) { go("home"); return; }
        const l = main.querySelector(".or-left"); if (l) l.textContent = fmtLeft(untilMidnight());
      }, 20000);
    };
    function btn(label, icon, cls, onClick) {
      const b = el(`<button class="or-btn ${cls || ""}" type="button">${icon ? ic(icon, 18) : ""}<span>${esc(label)}</span></button>`);
      b.onclick = onClick; return b;
    }

    // =================================================================
    //  Starting rounds
    // =================================================================
    let R = null, lastRound = null;
    function newRound(o) { return Object.assign({ i: 0, results: [], score: 0, usedK: new Set(), usedQ: new Set() }, o); }
    function startDaily(replay) {
      const dk = todayKey(), num = dayNum(dk), st = store();
      if (num < 1) return;
      if (replay && !entitled()) return upsell("Replaying today's Daily is part of Unlimited.");
      if (!replay && st.daily[dk]) return go("home");
      const round = newRound({ mode: replay ? "replay" : "daily", date: dk, title: "Daily #" + num + (replay ? " (replay)" : ""), prompts: dailyPrompts(dk) });
      if (!replay && st.cur && st.cur.mode === "daily" && st.cur.d === dk && Array.isArray(st.cur.res)) {
        round.results = st.cur.res.slice(0, ROUND_LEN).map((r) => ({ pid: String(r.pid || ""), text: String(r.text || ""), answer: cleanText(r.answer, 60), tier: TIERS[r.tier] ? r.tier : null, pts: TIERS[r.tier] ? TIERS[r.tier].pts : 0, k: String(r.k || ""), qid: QID.test(r.qid) ? r.qid : "", skipped: !!r.skipped, timeout: !!r.timeout }));
        // A prompt that was on screen when the page went away (reload, crash) counts as skipped,
        // the same as leaving it on purpose: it can't come back with a fresh clock.
        if (st.cur.open === round.results.length && round.results.length < ROUND_LEN) {
          const op = round.prompts[round.results.length];
          round.results.push({ pid: op.id, text: op.text, answer: "", tier: null, pts: 0, k: "", qid: "", skipped: true, timeout: false });
          R = round; persistDaily(); R = null;
        }
        round.i = round.results.length;
        round.results.forEach((r) => { round.score += r.pts; if (r.k) round.usedK.add(r.k); if (r.qid) round.usedQ.add(r.qid); });
        if (round.i >= ROUND_LEN) { lastRound = round; finishRound(); return; }
      }
      startRound(round);
    }
    function startUnlimited() {
      if (unlLeft() <= 0) return upsell("You've played today's 3 free Unlimited rounds. Come back tomorrow, or go Unlimited.");
      // A free round is used when its first prompt starts (see endLead), not when the tile is tapped.
      startRound(newRound({ mode: "unlimited", title: "Unlimited", prompts: pickPrompts(PROMPTS, ROUND_LEN) }));
    }
    function startArchive(dk) {
      if (!entitled() && !archiveFree(dk)) return upsell("Dailies older than 3 days are part of Unlimited.");
      startRound(newRound({ mode: "archive", date: dk, title: "Daily #" + dayNum(dk) + " · " + fmtDay(dk), prompts: dailyPrompts(dk) }));
    }
    function startPack(packId) {
      const idx = PACKS.findIndex((p) => p.id === packId); if (idx < 0) return;
      if (idx >= FREE_PACKS && !entitled()) return upsell("The " + PACKS[idx].name + " pack is part of Unlimited. The first " + FREE_PACKS + " packs are free.");
      startRound(newRound({ mode: "pack", packId, title: PACKS[idx].name, prompts: pickPrompts(PROMPTS.filter((p) => p.pack === packId), ROUND_LEN) }));
    }
    function startCustom(packId) {
      const st = store(), idx = st.packs.findIndex((p) => p.id === packId), pk = st.packs[idx]; if (!pk) return;
      if (!entitled() && idx >= FREE_CUSTOM.packs) return upsell("Free play includes 1 custom pack. Unlimited lets you play them all.");
      let ps = (pk.prompts || []).map((cp) => customToPrompt(cp, pk));
      if (!entitled()) ps = ps.slice(0, FREE_CUSTOM.prompts);
      if (!ps.length) { toast("Add a prompt to this pack first."); return; }
      startRound(newRound({ mode: "custom", packId, title: pk.name, prompts: shuffle(ps).slice(0, ROUND_LEN) }));
    }
    function startRound(round) { R = round; lastRound = round; unlockAudio(); go("play"); }

    // =================================================================
    //  Play
    // =================================================================
    // The clock keeps running while an answer is checked (so checks can't be used to stop it). If it
    // runs out mid-check, the verdict still counts. Time lost to a failed lookup is given back, up to
    // CREDIT_MS per prompt.
    const CREDIT_MS = 8000;
    const P = { phase: "idle", token: 0, tried: new Set(), busy: false, leadT: 0, leadN: 0, tries: 0, expired: false, credit: CREDIT_MS, pending: "" };
    const T = { total: SECS * 1000, left: SECS * 1000, running: false, last: 0, iv: 0, lastSec: SECS };
    let E = {}; // play elements

    SCREENS.play = function () {
      if (!R) return go("home");
      main.innerHTML = `<div class="or-wrap or-play">
        <div class="or-phead">
          <div class="or-ptitle">${esc(R.title)}</div>
          <div class="or-pips" aria-hidden="true">${R.prompts.map(() => "<i></i>").join("")}</div>
          <div class="or-score"><span>Score</span><b>${R.score}</b></div>
        </div>
        <div class="or-stage"></div>
        <div class="or-sr" role="status" aria-live="polite" aria-atomic="true"></div>
      </div>`;
      E = { pips: main.querySelectorAll(".or-pips i"), score: main.querySelector(".or-score b"), stage: main.querySelector(".or-stage"), sr: main.querySelector(".or-sr") };
      showPrompt();
    };
    function paintPips() {
      E.pips.forEach((pip, i) => {
        const r = R.results[i];
        pip.className = i === R.i && !r ? "or-cur" : r ? (r.tier ? "or-t-" + r.tier : "or-miss") : "";
      });
      E.score.textContent = R.score;
    }
    function showPrompt() {
      const p = R.prompts[R.i];
      P.token++; P.phase = "lead"; P.tried = new Set(); P.busy = false; P.tries = 0; P.expired = false; P.credit = CREDIT_MS; P.pending = "";
      stopTimer(); T.left = T.total; T.lastSec = SECS;
      const pk = p.custom ? null : packById(p.pack);
      E.stage.innerHTML = `<section class="or-pcard" data-phase="lead">
          <div class="or-pmeta"><span class="or-pnum">Prompt ${R.i + 1} of ${R.prompts.length}</span>${pk ? `<span class="or-ppack" style="--or-tc:${pk.hue}">${ic(pk.ic, 14)}${esc(pk.name)}</span>` : p.custom ? `<span class="or-ppack">${ic("pencil", 14)}Your prompt</span>` : ""}</div>
          <h2 class="or-ptext">${esc(p.text)}</h2>
          <div class="or-timer" role="timer" aria-label="Time left"><div class="or-tbar"><i></i></div><span class="or-tnum">${SECS}</span></div>
          <form class="or-aform" autocomplete="off" novalidate>
            <input class="or-input" type="text" name="or-answer" placeholder="Type your answer" maxlength="60" enterkeyhint="go" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" aria-label="Your answer">
            <button class="or-go" type="submit" aria-label="Submit answer">${ic("arrow", 22)}</button>
          </form>
          <div class="or-msg" aria-live="polite"></div>
          <div class="or-prow"><span class="or-checking" hidden>${SPIN}<span class="or-checking-t">Checking…</span></span><span class="or-tries"></span><span class="or-grow"></span><button class="or-btn or-ghost or-skip" type="button">${ic("skip", 18)}<span>Skip</span></button></div>
          <button class="or-lead" type="button" aria-label="Start now"><span class="or-lead-k">Prompt ${R.i + 1} of ${R.prompts.length}</span><b class="or-lead-n">3</b><span class="or-lead-t">Get ready · tap to start</span></button>
        </section>
        <section class="or-fb" hidden></section>`;
      Object.assign(E, {
        card: E.stage.querySelector(".or-pcard"), fb: E.stage.querySelector(".or-fb"), input: E.stage.querySelector(".or-input"), form: E.stage.querySelector(".or-aform"),
        msg: E.stage.querySelector(".or-msg"), bar: E.stage.querySelector(".or-tbar i"), num: E.stage.querySelector(".or-tnum"), timer: E.stage.querySelector(".or-timer"),
        checking: E.stage.querySelector(".or-checking"), checkingT: E.stage.querySelector(".or-checking-t"), tries: E.stage.querySelector(".or-tries"), lead: E.stage.querySelector(".or-lead"), leadN: E.stage.querySelector(".or-lead-n"),
      });
      paintPips(); paintTimer();
      E.form.addEventListener("submit", (e) => { e.preventDefault(); if (P.phase === "lead") { endLead(); return; } submit(); });
      E.lead.onclick = () => { endLead(); try { E.input.focus({ preventScroll: true }); } catch (e) { E.input.focus(); } };
      E.stage.querySelector(".or-skip").onclick = () => { if (P.phase === "lead") endLead(); skip(); };
      // Tapping or clicking the arrow must not take focus (and the iPad keyboard) away from the box.
      const goBtn = E.stage.querySelector(".or-go");
      goBtn.addEventListener("pointerdown", (e) => { if (document.activeElement === E.input) e.preventDefault(); });
      goBtn.addEventListener("mousedown", (e) => { if (document.activeElement === E.input) e.preventDefault(); });
      E.input.addEventListener("focus", keepVisible);
      // Focus inside the tap that got us here, so the iPad keyboard opens (and stays open) right away.
      try { E.input.focus({ preventScroll: true }); } catch (e) { try { E.input.focus(); } catch (e2) {} }
      P.leadN = 3; E.leadN.textContent = "3";
      const step = () => {
        if (P.phase !== "lead") return;
        P.leadN--;
        if (P.leadN <= 0) { endLead(); return; }
        E.leadN.textContent = String(P.leadN); E.leadN.classList.remove("or-pop"); void E.leadN.offsetWidth; E.leadN.classList.add("or-pop");
        P.leadT = later(step, 800);
      };
      P.leadT = later(step, 800);
    }
    function endLead() {
      if (P.phase !== "lead") return;
      clearTimeout(P.leadT); timers.delete(P.leadT);
      P.phase = "answer"; E.card.dataset.phase = "answer";
      E.lead.classList.add("or-gone"); later(() => { if (E.lead) E.lead.hidden = true; }, 260);
      if (R.mode === "unlimited" && !R.charged) { R.charged = true; useUnl(); }
      if (R.mode === "daily") persistDaily(true); // the prompt is now seen: a reload counts it as skipped
      SFX.go(); startTimer();
      if (document.activeElement !== E.input && !coarse) { try { E.input.focus({ preventScroll: true }); } catch (e) {} }
    }
    // ---- timer (keeps running while an answer is checked; pauses only while the page is hidden) ----
    function startTimer() { stopTimer(); T.running = true; T.last = performance.now(); T.iv = setInterval(tick, 100); paintTimer(); }
    function stopTimer() { if (T.iv) clearInterval(T.iv); T.iv = 0; T.running = false; }
    function pauseTimer() { if (!T.running) return; tick(); T.running = false; if (E.timer) E.timer.classList.add("or-paused"); }
    function resumeTimer() { if (!T.iv || closed) return; if (document.hidden) { visPaused = true; return; } T.running = true; T.last = performance.now(); if (E.timer) E.timer.classList.remove("or-paused"); }
    function tick() {
      if (!T.running) return;
      const n = performance.now(); T.left -= n - T.last; T.last = n;
      const sec = Math.ceil(Math.max(0, T.left) / 1000);
      if (sec !== T.lastSec) { T.lastSec = sec; if (sec <= 5 && sec > 0) SFX.tick(); }
      if (T.left <= 0) {
        T.left = 0; paintTimer();
        if (P.busy) { T.running = false; P.expired = true; return; } // wait for the verdict on the last answer
        timeUp(); return;
      }
      paintTimer();
    }
    function paintTimer() {
      if (!E.bar) return;
      const f = clamp(T.left / T.total, 0, 1);
      E.bar.style.transform = "scaleX(" + f.toFixed(4) + ")";
      E.num.textContent = String(Math.ceil(T.left / 1000));
      E.timer.classList.toggle("or-low", T.left <= 6000);
    }
    function say(html, kind) {
      E.msg.innerHTML = html; E.msg.className = "or-msg" + (kind ? " or-" + kind : "");
      if (kind === "bad") { E.form.classList.remove("or-shake"); void E.form.offsetWidth; E.form.classList.add("or-shake"); }
    }
    function refocus() {
      if (!E.input || document.activeElement === E.input) return;
      if (coarse && !root.contains(document.activeElement)) return; // don't pop the iPad keyboard up out of nowhere
      try { E.input.focus({ preventScroll: true }); } catch (e) {}
    }
    async function submit() {
      if (P.phase !== "answer") return;
      const raw = E.input.value, n = norm(raw), shown = esc(titleCase(raw));
      if (P.busy) { if (n) say("One moment — still checking <b>" + esc(P.pending) + "</b>.", "hint"); return; }
      if (!n) { say("Type an answer first.", "hint"); return; }
      const k = keyOf(n);
      if (R.usedK.has(k)) { say("You already used <b>" + shown + "</b> this round — try another.", "bad"); E.input.value = ""; SFX.bad(); refocus(); return; }
      if (P.tried.has(k)) { say("Already tried <b>" + shown + "</b> — try something else.", "bad"); E.input.value = ""; SFX.bad(); refocus(); return; }
      const p = R.prompts[R.i], token = P.token, t0 = performance.now();
      P.busy = true; P.pending = titleCase(raw);
      E.input.value = ""; // the box is free for the next guess while this one is checked
      E.checkingT.textContent = "Checking " + P.pending + "…";
      E.checking.hidden = false; E.card.classList.add("or-busy"); say("", "");
      let res;
      try { res = await check(p, raw); } catch (e) { res = { valid: false, reason: "unchecked", answer: titleCase(raw) }; }
      if (closed || token !== P.token || P.phase !== "answer") return;
      P.busy = false; P.pending = ""; E.checking.hidden = true; E.card.classList.remove("or-busy");
      if (res.valid && (R.usedK.has(res.k) || (res.qid && R.usedQ.has(res.qid)))) {
        say("You already used <b>" + esc(res.answer) + "</b> this round — try another.", "bad"); SFX.bad(); afterMiss(); return;
      }
      if (res.valid) { accept(p, res); return; }
      // Only a definite "no" blocks a retry; a lookup that failed can be tried again.
      if (res.reason === "wrong") P.tried.add(k);
      if (res.reason === "unchecked" && P.credit > 0) { const back = Math.min(P.credit, performance.now() - t0); P.credit -= back; T.left = Math.min(T.total, T.left + back); paintTimer(); }
      P.tries++;
      E.tries.textContent = plural(P.tries, "try", "tries");
      const a = "<b>" + esc(res.answer || titleCase(raw)) + "</b>";
      say(res.reason === "unchecked" ? "Couldn't check " + a + " just now — send it again, or try another answer."
        : res.reason === "unlisted" ? a + " isn't on the offline list for this one — try another."
        : res.reason === "needs-online" ? "This prompt can only be checked online, and the answer engine is offline. Skip it, or turn Online back on."
        : res.reason === "too-long" ? "That's a bit long — try a shorter answer."
        : a + " isn't " + esc(p.noun) + " — try again.", "bad");
      SFX.bad(); afterMiss();
    }
    // After a miss: if the clock ran out during the check, the prompt ends now; otherwise carry on.
    function afterMiss() {
      if (P.expired) {
        if (T.left <= 0) { timeUp(); return; }
        P.expired = false; resumeTimer();
      }
      refocus();
    }
    function accept(p, res) {
      stopTimer(); P.phase = "feedback"; E.card.dataset.phase = "done";
      bumpCount(p.id, res.qid || res.k);
      R.usedK.add(res.k); R.usedK.add(keyOf(res.answer)); if (res.qid) R.usedQ.add(res.qid);
      const r = { pid: p.id, text: p.text, answer: res.answer, tier: res.tier, pts: res.pts, k: res.k, qid: res.qid || "", R: res.R, label: res.label || "" };
      R.results[R.i] = r; R.score += res.pts;
      persistDaily();
      if (res.tier === "trap") SFX.trap(); else SFX.good(TIERS[res.tier].lvl - 1);
      showFeedback(p, res);
    }
    function skip(timeout) {
      if (P.phase !== "answer") return;
      stopTimer(); P.token++; P.phase = "feedback"; P.busy = false; E.card.dataset.phase = "done";
      if (E.checking) E.checking.hidden = true;
      const p = R.prompts[R.i];
      R.results[R.i] = { pid: p.id, text: p.text, answer: "", tier: null, pts: 0, skipped: !timeout, timeout: !!timeout };
      persistDaily();
      if (timeout) SFX.time();
      showFeedback(p, null, timeout);
    }
    function timeUp() { skip(true); }
    function persistDaily(open) {
      if (R.mode !== "daily") return;
      store().cur = { mode: "daily", d: R.date, i: R.results.length, open: open ? R.i : -1, res: R.results.map((r) => ({ pid: r.pid, text: r.text, answer: r.answer, tier: r.tier, k: r.k, qid: r.qid, skipped: !!r.skipped, timeout: !!r.timeout })) };
      save(true);
    }
    function examplesFor(p) {
      if (!p.lmap || !p.lmap.size) return [];
      const by = { c: [], u: [], r: [] };
      p.lmap.forEach((e) => { if (by[e.t] && by[e.t].indexOf(e.d) < 0) by[e.t].push(e.d); });
      const pick = (a) => (a.length ? a[Math.floor(Math.random() * a.length)] : null);
      return [pick(by.c), pick(by.u), pick(by.r)].filter(Boolean);
    }
    function showFeedback(p, res, timeout) {
      if (E.input) { try { E.input.blur(); } catch (e) {} }
      const last = R.i >= R.prompts.length - 1;
      const fb = E.fb;
      if (res) {
        const T0 = TIERS[res.tier];
        const chips = [res.seen ? "Picked here " + plural(res.seen, "time") + " before" : "First time picked here"];
        fb.className = "or-fb or-t-" + res.tier;
        fb.innerHTML = `<div class="or-fb-top"><span class="or-badge">${ic(res.tier === "trap" ? "eye" : "sparkle", 16)}${esc(T0.name)}</span><span class="or-pts">+${res.pts}</span></div>
          <div class="or-fb-ans">${esc(res.answer)}</div>
          <div class="or-meter" role="img" aria-label="Rarity ${T0.lvl} of 6">${[1, 2, 3, 4, 5, 6].map((i) => `<i class="${i <= T0.lvl ? "on" : ""}"></i>`).join("")}</div>
          <p class="or-fb-line">${esc(res.line)}</p>
          <p class="or-fb-why">${esc(res.why)}</p>
          <p class="or-fb-sum" hidden></p>
          <div class="or-fb-links"></div>
          <div class="or-fb-chips">${chips.map((c) => `<span>${esc(c)}</span>`).join("")}</div>
          <div class="or-fb-acts"><button class="or-btn or-primary or-next" type="button">${esc(last ? "See results" : "Next prompt")}${ic("arrow", 18)}</button></div>`;
        const links = fb.querySelector(".or-fb-links");
        if (res.title) links.appendChild(el(`<a class="or-link or-wp" href="https://en.wikipedia.org/wiki/${encodeURIComponent(res.title.replace(/ /g, "_"))}" target="_blank" rel="noopener noreferrer">${ic("external", 15)}Read on Wikipedia</a>`));
        else if (res.qid && QID.test(res.qid)) links.appendChild(el(`<a class="or-link" href="https://www.wikidata.org/wiki/${res.qid}" target="_blank" rel="noopener noreferrer">${ic("external", 15)}More about it</a>`));
        if (res.title && engineMode() === "online") {
          const sumEl = fb.querySelector(".or-fb-sum"), token = P.token;
          const cached = bget("wp", cleanText(res.title, 200));
          if (cached !== null) { sumEl.hidden = false; sumEl.innerHTML = SPIN + " Loading a summary…"; sumEl.classList.add("or-dim"); }
          summary(res.title).then((s) => {
            if (closed || token !== P.token || !sumEl.isConnected) return;
            if (!s) { sumEl.hidden = true; return; }
            sumEl.hidden = false; sumEl.classList.remove("or-dim"); sumEl.textContent = s.x;
            const wp = links.querySelector(".or-wp"); if (wp) wp.href = s.u;
          }).catch(() => { if (sumEl.isConnected) sumEl.hidden = true; });
        }
      } else {
        const ex = examplesFor(p);
        fb.className = "or-fb or-miss";
        fb.innerHTML = `<div class="or-fb-top"><span class="or-badge">${ic(timeout ? "timer" : "skip", 16)}${timeout ? "Time's up" : "Skipped"}</span><span class="or-pts">+0</span></div>
          <p class="or-fb-line">${timeout ? "The clock beat you to it this time." : "No problem — on to the next one."}</p>
          ${ex.length ? `<p class="or-fb-why">Some right answers: ${ex.map((x) => "<b>" + esc(x) + "</b>").join(", ")}.</p>` : ""}
          <div class="or-fb-acts"><button class="or-btn or-primary or-next" type="button">${esc(last ? "See results" : "Next prompt")}${ic("arrow", 18)}</button></div>`;
      }
      fb.hidden = false;
      paintPips();
      // Screen readers: announce the verdict (focus moves to the Next button, which alone says little).
      if (E.sr) { const sr = E.sr, msg = res ? TIERS[res.tier].name + ", plus " + res.pts + " points: " + res.answer + "." : (timeout ? "Time's up." : "Skipped.") + " No points."; sr.textContent = ""; later(() => { sr.textContent = msg; }, 120); }
      const nx = fb.querySelector(".or-next");
      nx.onclick = () => next();
      try { nx.focus({ preventScroll: true }); } catch (e) {}
      later(() => { try { fb.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) {} }, 60);
    }
    function next() {
      if (P.phase !== "feedback") return;
      R.i++;
      if (R.i >= R.prompts.length) { finishRound(); return; }
      showPrompt();
    }
    function stopPlay() { stopTimer(); P.token++; P.phase = "idle"; clearTimeout(P.leadT); E = {}; }
    // Leaving mid-prompt: the Daily keeps its progress (the open prompt counts as skipped).
    // Leaving during the "get ready" count (the prompt isn't shown yet) or after a result costs nothing.
    function confirmLeave(then) {
      if (!R || P.phase === "idle") return then();
      const daily = R.mode === "daily";
      const nothingLost = daily ? P.phase !== "answer" : P.phase === "lead" && !R.results.length;
      if (nothingLost) { R = null; return then(); }
      const usedFree = R.mode === "unlimited" && R.charged && !entitled();
      confirmSheet({
        title: "Leave this round?",
        body: daily ? "Your Daily progress is saved. The prompt you're on counts as skipped." : "This round won't be saved." + (usedFree ? " It still counts as one of today's 3 free rounds." : ""),
        ok: "Leave", danger: !daily,
        onOk: () => { forfeitOpen(); R = null; then(); },
      });
    }
    function forfeitOpen() {
      if (!R || R.mode !== "daily" || P.phase !== "answer") return;
      const p = R.prompts[R.i];
      if (!R.results[R.i]) R.results[R.i] = { pid: p.id, text: p.text, answer: "", tier: null, pts: 0, skipped: true };
      persistDaily();
    }
    function finishRound() {
      const round = R || lastRound; if (!round) return go("home");
      stopTimer(); P.phase = "idle";
      const st = store(), total = round.results.reduce((s, r) => s + (r.pts || 0), 0);
      round.score = total;
      const tiers = round.results.map((r) => r.tier || "-");
      if (round.mode === "daily") { st.daily[round.date] = { s: total, n: dayNum(round.date), t: tiers.join(","), at: Date.now() }; delete st.cur; trimMap(st.daily, LIMITS.daily); }
      if (round.mode === "archive") st.archive[round.date] = Math.max(st.archive[round.date] | 0, total);
      const s = st.stats;
      s.games++; s.total += total; s.best = Math.max(s.best, total);
      round.results.forEach((r) => {
        if (!r.tier) return;
        s.tiers[r.tier] = (s.tiers[r.tier] || 0) + 1;
        const b = s.bestAns;
        if (!b || r.pts > b.pts || (r.pts === b.pts && (r.R || 0) > (b.R || 0))) s.bestAns = { a: cleanText(r.answer, 60), p: cleanText(r.text, 80), pts: r.pts, tier: r.tier, R: r.R || 0, d: todayKey() };
      });
      s.hist.push({ d: todayKey(), s: total, m: round.mode });
      if (s.hist.length > LIMITS.hist) s.hist.splice(0, s.hist.length - LIMITS.hist);
      s.maxStreak = Math.max(s.maxStreak, streakNow());
      save(true);
      SFX.done();
      lastRound = round; R = null;
      go("summary", round);
    }
    function trimMap(m, lim) { const ks = Object.keys(m).sort(); if (ks.length > lim) ks.slice(0, ks.length - lim).forEach((k) => delete m[k]); }
    function shareFromDaily(dk) {
      const d = store().daily[dk]; if (!d) return "";
      const tiers = String(d.t || "").split(",");
      return shareText({ mode: "daily", date: dk, results: tiers.map((t) => (TIERS[t] ? { tier: t, pts: TIERS[t].pts } : { tier: null })) }, d.s | 0);
    }
    function shareSheet(text) {
      sheet(`<h2 class="or-sh-t">Share your result</h2><pre class="or-share">${esc(text)}</pre>
        <div class="or-sh-actions"><button class="or-btn or-primary or-copy" type="button" data-autofocus>${ic("copy", 18)} Copy</button>${navigator.share ? `<button class="or-btn or-share-btn" type="button">${ic("share", 18)} Share…</button>` : ""}<button class="or-btn or-ghost" type="button" data-close>Done</button></div>`,
      (sh) => {
        sh.querySelector(".or-copy").onclick = async () => { toast((await copyText(text)) ? "Copied to the clipboard." : "Couldn't copy — select the text instead."); };
        const sb = sh.querySelector(".or-share-btn"); if (sb) sb.onclick = () => { try { const r = navigator.share({ text }); if (r && r.catch) r.catch(() => {}); } catch (e) {} };
      });
    }

    // =================================================================
    //  Summary
    // =================================================================
    SCREENS.summary = function (round) {
      round = round || lastRound; if (!round) return go("home");
      const st = store(), total = round.score, text = shareText(round, total);
      const best = round.results.filter((r) => r.tier).sort((a, b) => b.pts - a.pts || (b.R || 0) - (a.R || 0))[0];
      const verdict = total >= 600 ? "Wonderfully odd. Take a bow." : total >= 400 ? "Way off the beaten path." : total >= 220 ? "A solid round." : total > 0 ? "Every round is a fresh start." : "The next one is yours.";
      const again = round.mode === "unlimited" ? ["Play another", "infinity"] : round.mode === "pack" || round.mode === "custom" ? ["Play this pack again", "refresh"] : null;
      main.innerHTML = `<div class="or-wrap or-sum">
        <section class="or-sum-hero">
          <div class="or-eyebrow">${ic("trophy", 16)}<span>${esc(round.title)}</span></div>
          <div class="or-sum-score"><b>${total}</b><span>points</span></div>
          <p class="or-sum-v">${esc(verdict)}</p>
          <div class="or-sum-stats"><div><b>${streakNow()}</b><span>Day streak</span></div><div><b>${st.stats.best}</b><span>Best score</span></div><div><b>${st.stats.games}</b><span>Games played</span></div></div>
        </section>
        ${best ? `<section class="or-card or-bestcard or-t-${best.tier}"><span class="or-badge">${ic("star", 16)}Best answer</span><b>${esc(best.answer)}</b><span>${esc(best.text)} · ${esc(TIERS[best.tier].name)} · +${best.pts}</span></section>` : ""}
        <section class="or-card"><h3 class="or-h3">Your answers</h3><ol class="or-sum-list">${round.results.map((r, i) => `<li><span class="or-sl-n">${i + 1}</span><span class="or-sl-t"><b>${esc(r.text)}</b><span>${r.tier ? esc(r.answer) : r.timeout ? "Time's up" : "Skipped"}</span></span>${r.tier ? `<span class="or-pill or-t-${r.tier}">${esc(TIERS[r.tier].name)}</span>` : `<span class="or-pill or-miss">—</span>`}<span class="or-sl-p">+${r.pts | 0}</span></li>`).join("")}</ol></section>
        <section class="or-card"><h3 class="or-h3">Share</h3><pre class="or-share">${esc(text)}</pre>
          <div class="or-row"><button class="or-btn or-copy" type="button">${ic("copy", 18)}<span>Copy result</span></button>${navigator.share ? `<button class="or-btn or-share-btn" type="button">${ic("share", 18)}<span>Share…</span></button>` : ""}</div></section>
        <div class="or-sum-acts"></div>
      </div>`;
      const acts = main.querySelector(".or-sum-acts");
      if (again) acts.appendChild(btn(again[0], again[1], "or-primary or-big", () => (round.mode === "unlimited" ? startUnlimited() : round.mode === "pack" ? startPack(round.packId) : startCustom(round.packId))));
      acts.appendChild(btn("Home", "home", again ? "" : "or-primary or-big", () => go("home")));
      main.querySelector(".or-copy").onclick = async () => { toast((await copyText(text)) ? "Copied to the clipboard." : "Couldn't copy — select the text instead."); };
      const sb = main.querySelector(".or-share-btn"); if (sb) sb.onclick = () => { try { const r = navigator.share({ text }); if (r && r.catch) r.catch(() => {}); } catch (e) {} };
    };

    // =================================================================
    //  Themed packs + Archive
    // =================================================================
    SCREENS.packs = function () {
      const own = entitled();
      main.innerHTML = `<div class="or-wrap"><h1 class="or-h1">Themed packs</h1><p class="or-lede">Seven prompts from one theme, answers checked the same way as the Daily.${own ? "" : " The first " + FREE_PACKS + " packs are free."}</p>
        <div class="or-packs">${PACKS.map((pk, i) => { const n = PROMPTS.filter((p) => p.pack === pk.id).length, locked = !own && i >= FREE_PACKS;
          return `<button class="or-pack${locked ? " or-locked" : ""}" type="button" data-pack="${pk.id}" style="--or-tc:${pk.hue}"><span class="or-pack-ic">${ic(pk.ic, 26)}</span><b>${esc(pk.name)}</b><span class="or-dim">${n} prompts</span><span class="or-pack-go">${locked ? ic("lock", 16) + "Unlimited" : ic("play", 14) + "Play"}</span></button>`; }).join("")}</div></div>`;
      main.querySelectorAll("[data-pack]").forEach((b) => (b.onclick = () => startPack(b.dataset.pack)));
    };
    SCREENS.archive = function () {
      const own = entitled(), days = archiveDays(), st = store();
      main.innerHTML = `<div class="or-wrap"><h1 class="or-h1">Archive</h1><p class="or-lede">Replay any past Daily. Archive games don't change your streak.${own ? "" : " The last 3 days are free."}</p>
        ${days.length ? `<div class="or-list">${days.map((d) => { const locked = !own && !archiveFree(d), dd = st.daily[d], ar = st.archive[d];
          return `<div class="or-row-item${locked ? " or-locked" : ""}"><span class="or-ri-ic">${ic("calendar", 20)}</span><span class="or-ri-t"><b>Daily #${dayNum(d)}</b><span>${fmtDay(d)}${dd ? " · played that day: " + (dd.s | 0) : ""}${ar != null ? " · best replay: " + ar : ""}</span></span><button class="or-btn${locked ? "" : " or-primary"}" type="button" data-day="${d}">${ic(locked ? "lock" : "play", 16)}<span>${locked ? "Unlimited" : "Play"}</span></button></div>`; }).join("")}</div>`
        : `<div class="or-empty">${ic("archive", 34)}<b>No past Dailies yet</b><span>Daily #1 was ${fmtDay(LAUNCH)}. Come back tomorrow.</span></div>`}</div>`;
      main.querySelectorAll("[data-day]").forEach((b) => (b.onclick = () => startArchive(b.dataset.day)));
    };

    // =================================================================
    //  Make your own
    // =================================================================
    const canAddPack = () => entitled() ? store().packs.length < MAX_CUSTOM.packs : store().packs.length < FREE_CUSTOM.packs;
    const canAddPrompt = (pk) => (pk.prompts || []).length < (entitled() ? MAX_CUSTOM.prompts : FREE_CUSTOM.prompts);
    const packIndex = (id) => store().packs.findIndex((p) => p.id === id);
    const packLocked = (id) => !entitled() && packIndex(id) >= FREE_CUSTOM.packs;
    SCREENS.make = function () {
      const own = entitled(), packs = store().packs;
      main.innerHTML = `<div class="or-wrap"><h1 class="or-h1">Make your own</h1>
        <p class="or-lede">Write prompts, choose how answers are checked, group them into packs and share them with a code.${own ? "" : " Free: 1 pack with up to 5 prompts."}</p>
        <div class="or-row or-make-acts"></div>
        ${packs.length ? `<div class="or-list">${packs.map((pk, i) => { const locked = !own && i >= FREE_CUSTOM.packs, n = (pk.prompts || []).length;
          return `<div class="or-row-item or-cpack${locked ? " or-locked" : ""}" data-id="${esc(pk.id)}"><span class="or-ri-ic">${ic("pencil", 20)}</span><span class="or-ri-t"><b>${esc(pk.name)}</b><span>${plural(n, "prompt")}${locked ? " · needs Unlimited" : !own && n > FREE_CUSTOM.prompts ? " · free play uses the first " + FREE_CUSTOM.prompts : ""}</span></span>
            <span class="or-ri-acts"><button class="or-btn or-primary" type="button" data-act="play" ${n ? "" : "disabled"}>${ic(locked ? "lock" : "play", 16)}<span>Play</span></button><button class="or-iconbtn" type="button" data-act="edit" aria-label="Edit pack">${ic("pencil", 18)}</button><button class="or-iconbtn" type="button" data-act="share" aria-label="Share pack" ${n ? "" : "disabled"}>${ic("share", 18)}</button><button class="or-iconbtn or-del" type="button" data-act="del" aria-label="Delete pack">${ic("trash", 18)}</button></span></div>`; }).join("")}</div>`
        : `<div class="or-empty">${ic("pencil", 34)}<b>No packs yet</b><span>Make a pack, add a prompt like “Name a volcano”, and play it.</span></div>`}</div>`;
      const acts = main.querySelector(".or-make-acts");
      acts.appendChild(btn("New pack", "plus", "or-primary", () => newPack()));
      acts.appendChild(btn("Import a pack", "download", "", () => importSheet()));
      main.querySelectorAll(".or-cpack").forEach((row) => {
        const id = row.dataset.id;
        row.querySelectorAll("[data-act]").forEach((b) => (b.onclick = () => {
          const a = b.dataset.act, pk = store().packs.find((p) => p.id === id); if (!pk) return;
          if (a === "play") startCustom(id);
          else if (a === "edit") { if (packLocked(id)) upsell("Editing more than 1 custom pack is part of Unlimited."); else go("packedit", id); }
          else if (a === "share") shareCodeSheet(pk);
          else if (a === "del") confirmSheet({ title: "Delete “" + pk.name + "”?", body: "This deletes the pack and its " + plural((pk.prompts || []).length, "prompt") + ". This can't be undone.", ok: "Delete", danger: true, onOk: () => { const i = packIndex(id); if (i >= 0) store().packs.splice(i, 1); save(true); go("make"); toast("Pack deleted."); } });
        }));
      });
    };
    function newPack() {
      if (!canAddPack()) return entitled() ? limitMsg("You have " + MAX_CUSTOM.packs + " packs, the most there can be. Delete one to make another.") : upsell("Free play includes 1 custom pack. Unlimited removes the limit.");
      const pk = { id: "p_" + uid(), name: "My pack " + (store().packs.length + 1), prompts: [] };
      store().packs.push(pk); save(true); go("packedit", pk.id);
    }
    function shareCodeSheet(pk) {
      const code = exportPack(pk), text = "Oddly Right pack: " + pk.name + " (" + plural((pk.prompts || []).length, "prompt") + ")\n" + code;
      if (code.length - 7 > CODE_MAX) {
        const big = (pk.prompts || []).slice().sort((a, b) => (b.list || []).length - (a.list || []).length).slice(0, 3).map((cp) => "“" + cp.text + "”");
        return confirmSheet({ title: "This pack is too big to share", body: "Its code would be too long to paste. Shorten the answer lists of the biggest prompts (" + big.join(", ") + "), or split it into two packs.", ok: "OK", cancel: "Close", onOk: () => {} });
      }
      sheet(`<h2 class="or-sh-t">Share “${esc(pk.name)}”</h2><p class="or-sh-p">Send this code to a friend. They can paste it into Make your own › Import a pack.</p>
        <textarea class="or-code" readonly rows="4" aria-label="Share code">${esc(text)}</textarea>
        <div class="or-sh-actions"><button class="or-btn or-primary or-copy" type="button" data-autofocus>${ic("copy", 18)} Copy code</button>${navigator.share ? `<button class="or-btn or-share-btn" type="button">${ic("share", 18)} Share…</button>` : ""}<button class="or-btn or-ghost" type="button" data-close>Done</button></div>`,
      (sh) => {
        sh.querySelector(".or-copy").onclick = async () => toast((await copyText(text)) ? "Code copied." : "Couldn't copy — select the text instead.");
        const sb = sh.querySelector(".or-share-btn"); if (sb) sb.onclick = () => { try { const r = navigator.share({ text }); if (r && r.catch) r.catch(() => {}); } catch (e) {} };
        const ta = sh.querySelector(".or-code"); ta.onfocus = () => ta.select();
      });
    }
    function importSheet() {
      sheet(`<h2 class="or-sh-t">Import a pack</h2><p class="or-sh-p">Paste a pack code (it starts with ODDLY1-).</p>
        <textarea class="or-code or-import-in" rows="4" placeholder="ODDLY1-…" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Pack code" data-autofocus></textarea>
        <p class="or-sh-msg" role="alert"></p>
        <div class="or-sh-actions"><button class="or-btn or-primary or-imp" type="button">${ic("download", 18)} Import</button><button class="or-btn or-ghost" type="button" data-close>Cancel</button></div>`,
      (sh) => {
        const ta = sh.querySelector(".or-import-in"), msg = sh.querySelector(".or-sh-msg");
        sh.querySelector(".or-imp").onclick = () => {
          let pk;
          try { pk = importCode(ta.value); } catch (e) { msg.textContent = e && e.message ? e.message : "That code didn't work."; return; }
          if (!canAddPack()) {
            if (entitled()) { msg.textContent = "You have " + MAX_CUSTOM.packs + " packs, the most there can be. Delete one to import this pack."; return; }
            closeSheet(); upsell("Free play includes 1 custom pack. Unlimited lets you import more."); return;
          }
          if (!entitled() && pk.prompts.length > FREE_CUSTOM.prompts) { closeSheet(); upsell("That pack has " + pk.prompts.length + " prompts. Free packs hold up to " + FREE_CUSTOM.prompts + "."); return; }
          store().packs.push(pk); save(true); closeSheet(); go("make"); toast("Imported “" + pk.name + "” with " + plural(pk.prompts.length, "prompt") + ".");
        };
      });
    }
    SCREENS.packedit = function (id) {
      const pk = store().packs.find((p) => p.id === id); if (!pk) return go("make");
      const own = entitled(), n = (pk.prompts || []).length;
      main.innerHTML = `<div class="or-wrap">
        <label class="or-field"><span>Pack name</span><input class="or-text or-pname" type="text" maxlength="40" value="${esc(pk.name)}" autocapitalize="sentences" autocomplete="off" spellcheck="false"></label>
        <div class="or-row or-between"><h2 class="or-h2">Prompts <span class="or-dim">${n}${own ? "" : " / " + FREE_CUSTOM.prompts}</span></h2><span class="or-row or-pe-acts"></span></div>
        ${n ? `<div class="or-list">${pk.prompts.map((cp) => `<div class="or-row-item" data-id="${esc(cp.id)}"><span class="or-ri-ic">${ic(cp.cls && cp.cls.length ? "cloud" : "list", 20)}</span><span class="or-ri-t"><b>${esc(cp.text)}</b><span>${esc(checkSummary(cp))}</span></span><span class="or-ri-acts"><button class="or-iconbtn" type="button" data-act="edit" aria-label="Edit prompt">${ic("pencil", 18)}</button><button class="or-iconbtn or-del" type="button" data-act="del" aria-label="Delete prompt">${ic("trash", 18)}</button></span></div>`).join("")}</div>`
        : `<div class="or-empty">${ic("plus", 34)}<b>No prompts yet</b><span>Add one, like “Name a volcano” or “Name a Pokémon”.</span></div>`}
        <div class="or-row or-pe-bottom"></div></div>`;
      const nameIn = main.querySelector(".or-pname");
      nameIn.addEventListener("input", () => { pk.name = cleanText(nameIn.value, 40) || "My pack"; save(); });
      nameIn.addEventListener("blur", () => { nameIn.value = pk.name; save(true); });
      const acts = main.querySelector(".or-pe-acts");
      acts.appendChild(btn("Add prompt", "plus", "or-primary", () => { if (!canAddPrompt(pk)) return entitled() ? limitMsg("This pack is full (" + MAX_CUSTOM.prompts + " prompts). Start a new pack for more.") : upsell("Free packs hold up to " + FREE_CUSTOM.prompts + " prompts. Unlimited removes the limit."); go("promptedit", { pack: pk.id, id: null }); }));
      const bottom = main.querySelector(".or-pe-bottom");
      if (n) bottom.appendChild(btn("Play this pack", "play", "or-primary or-big", () => startCustom(pk.id)));
      if (n) bottom.appendChild(btn("Share", "share", "", () => shareCodeSheet(pk)));
      main.querySelectorAll(".or-row-item[data-id]").forEach((row) => row.querySelectorAll("[data-act]").forEach((b) => (b.onclick = () => {
        const cp = pk.prompts.find((x) => x.id === row.dataset.id); if (!cp) return;
        if (b.dataset.act === "edit") go("promptedit", { pack: pk.id, id: cp.id });
        else confirmSheet({ title: "Delete this prompt?", body: "“" + cp.text + "” will be removed from the pack.", ok: "Delete", danger: true, onOk: () => { pk.prompts = pk.prompts.filter((x) => x.id !== cp.id); save(true); go("packedit", pk.id); } });
      })));
    };
    function checkSummary(cp) {
      const parts = [];
      if (cp.cls && cp.cls.length) parts.push("Wikidata: " + cp.cls.map((c) => c.label).join(", "));
      if (cp.list && cp.list.length) parts.push(plural(cp.list.length, "listed answer"));
      return parts.join(" · ") || "No checks yet";
    }

    // ---------- prompt editor ----------
    let draft = null;
    const editorDirty = () => !!(draft && draft.dirty);
    SCREENS.promptedit = function (arg) {
      const pk = store().packs.find((p) => p.id === arg.pack); if (!pk) return go("make");
      const cp = arg.id ? pk.prompts.find((x) => x.id === arg.id) : null;
      draft = { text: cp ? cp.text : "Name a ", cls: cp ? (cp.cls || []).map((c) => Object.assign({}, c)) : [], listText: cp ? listToText(cp.list) : "", dirty: false };
      main.innerHTML = `<div class="or-wrap or-editor">
        <h1 class="or-h1">${cp ? "Edit prompt" : "New prompt"}</h1>
        <label class="or-field"><span>Prompt</span><input class="or-text or-ptext-in" type="text" maxlength="80" value="${esc(draft.text)}" placeholder="Name a volcano" autocapitalize="sentences" autocomplete="off" spellcheck="false"></label>
        <section class="or-card">
          <h3 class="or-h3">${ic("cloud", 18)} Look it up online</h3>
          <p class="or-dim">Type a category and pick the matching Wikidata class. Any member of that class counts as right.</p>
          <form class="or-row or-cls-form" autocomplete="off"><input class="or-text or-cls-in" type="text" maxlength="60" placeholder="volcano, dog breed, Pokémon…" enterkeyhint="search" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Category"><button class="or-btn" type="submit">${ic("search", 18)}<span>Find</span></button></form>
          <div class="or-cls-res" aria-live="polite"></div>
          <div class="or-cls-sel"></div>
        </section>
        <section class="or-card">
          <h3 class="or-h3">${ic("list", 18)} My own list</h3>
          <p class="or-dim">One answer per line. Start a line with * to mark an answer as common (it scores less). Works offline, too.</p>
          <textarea class="or-text or-list-in" rows="7" placeholder="* Etna&#10;* Vesuvius&#10;Stromboli&#10;Eyjafjallajökull" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Accepted answers">${esc(draft.listText)}</textarea>
        </section>
        <p class="or-sh-msg or-ed-msg" role="alert"></p>
        <div class="or-row or-ed-acts"></div>
      </div>`;
      const tIn = main.querySelector(".or-ptext-in"), lIn = main.querySelector(".or-list-in"), cIn = main.querySelector(".or-cls-in"), res = main.querySelector(".or-cls-res"), sel = main.querySelector(".or-cls-sel"), msg = main.querySelector(".or-ed-msg");
      tIn.addEventListener("input", () => { draft.text = tIn.value; draft.dirty = true; });
      lIn.addEventListener("input", () => { draft.listText = lIn.value; draft.dirty = true; });
      let searchTok = 0;
      main.querySelector(".or-cls-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const q = cleanText(cIn.value, 60); if (!q) return;
        if (engineMode() !== "online") { res.innerHTML = `<p class="or-note">${ic("cloudOff", 16)} The online engine is off right now. You can still use your own list below.</p>`; return; }
        const tok = ++searchTok;
        res.innerHTML = `<p class="or-note">${SPIN} Searching Wikidata…</p>`;
        let items;
        try { items = await lookupClass(q); markUp(); } catch (err) { if (tok !== searchTok || closed) return; markDown(err); res.innerHTML = `<p class="or-note">${ic("cloudOff", 16)} Couldn't reach Wikidata just now. Try again in a minute, or use your own list.</p>`; return; }
        if (tok !== searchTok || closed) return;
        if (!items.length) { res.innerHTML = `<p class="or-note">No matches for “${esc(q)}”. Try a simpler word, like “volcano” or “dog breed”.</p>`; return; }
        res.innerHTML = `<div class="or-cls-list">${items.map((it, i) => `<button class="or-cls-opt" type="button" data-i="${i}"><span><b>${esc(it.label || it.id)}</b><span>${esc(it.desc || "No description")}</span></span><span class="or-qid">${esc(it.id)}${it.cls ? "" : " · not a class"}</span><span class="or-use">${ic("plus", 16)}Use</span></button>`).join("")}</div>`;
        res.querySelectorAll(".or-cls-opt").forEach((b) => (b.onclick = () => {
          const it = items[+b.dataset.i]; if (!it) return;
          if (draft.cls.some((c) => c.id === it.id)) return;
          if (draft.cls.length >= 3) { msg.textContent = "Up to 3 categories per prompt."; return; }
          draft.cls.push({ id: it.id, label: it.label || it.id, desc: it.desc || "" }); draft.dirty = true; msg.textContent = "";
          paintSel(); res.innerHTML = "";
        }));
      });
      function paintSel() {
        sel.innerHTML = draft.cls.length ? draft.cls.map((c, i) => `<div class="or-cls-chip"><span class="or-cls-chip-t"><b>${esc(c.label)}</b> <span class="or-qid">${esc(c.id)}</span>${c.desc ? `<span class="or-dim">${esc(c.desc)}</span>` : ""}</span><span class="or-row"><button class="or-btn or-sm" type="button" data-ex="${i}">${ic("eye", 16)}<span>Examples</span></button><button class="or-iconbtn or-del" type="button" data-rm="${i}" aria-label="Remove ${esc(c.label)}">${ic("x", 18)}</button></span><div class="or-ex" hidden></div></div>`).join("") : "";
        sel.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => { draft.cls.splice(+b.dataset.rm, 1); draft.dirty = true; paintSel(); }));
        sel.querySelectorAll("[data-ex]").forEach((b) => (b.onclick = async () => {
          const c = draft.cls[+b.dataset.ex], box = b.closest(".or-cls-chip").querySelector(".or-ex"); if (!c) return;
          box.hidden = false; box.innerHTML = SPIN + " Loading examples…";
          try { const ex = await classExamples(c.id); if (closed || !box.isConnected) return; box.textContent = ex.length ? "For example: " + ex.join(", ") : "No examples found — this may not be a category."; }
          catch (err) { if (box.isConnected) box.textContent = "Couldn't load examples right now."; }
        }));
      }
      paintSel();
      const acts = main.querySelector(".or-ed-acts");
      acts.appendChild(btn("Save prompt", "check", "or-primary or-big", () => {
        const text = cleanText(draft.text, 80).replace(/^name an?\s*$/i, "");
        const list = parseListText(draft.listText);
        if (!text || /^name\s*(an?)?$/i.test(text)) { msg.textContent = "Write the prompt, like “Name a volcano”."; tIn.focus(); return; }
        if (!draft.cls.length && !list.length) { msg.textContent = "Add a Wikidata category or at least one answer to your list."; return; }
        const pkNow = store().packs.find((p) => p.id === arg.pack); if (!pkNow) return go("make");
        const data = { text, cls: draft.cls.map((c) => ({ id: c.id, label: cleanText(c.label, 60), desc: cleanText(c.desc, 160) })), list };
        if (cp) { const target = pkNow.prompts.find((x) => x.id === cp.id); if (target) Object.assign(target, data); }
        else {
          if (!canAddPrompt(pkNow)) { if (entitled()) { msg.textContent = "This pack is full (" + MAX_CUSTOM.prompts + " prompts). Start a new pack for more."; return; } return upsell("Free packs hold up to " + FREE_CUSTOM.prompts + " prompts."); }
          pkNow.prompts.push(Object.assign({ id: "c_" + uid() }, data));
        }
        save(true); draft = null; go("packedit", arg.pack); toast("Prompt saved.");
      }));
      acts.appendChild(btn("Cancel", "", "or-ghost", () => back()));
      if (!cp) { try { tIn.focus({ preventScroll: true }); tIn.setSelectionRange(tIn.value.length, tIn.value.length); } catch (e) {} }
    };

    // =================================================================
    //  Stats, How to play, Settings
    // =================================================================
    SCREENS.stats = function () {
      const st = store(), s = st.stats, hist = s.hist.slice(-14), streak = streakNow();
      const avg = s.games ? Math.round(s.total / s.games) : 0, tmax = Math.max(1, ...TIER_ORDER.map((t) => s.tiers[t] || 0));
      const hmax = Math.max(100, ...hist.map((h) => h.s || 0));
      const W = 560, Hh = 150, bw = hist.length ? Math.min(34, (W - 20) / hist.length - 8) : 30;
      const chart = hist.length ? `<svg class="or-chart" viewBox="0 0 ${W} ${Hh + 26}" role="img" aria-label="Scores of your last ${hist.length} rounds">
          <line x1="0" y1="${Hh + 0.5}" x2="${W}" y2="${Hh + 0.5}" class="or-axis"/>
          ${hist.map((h, i) => { const x = 10 + i * ((W - 20) / hist.length) + ((W - 20) / hist.length - bw) / 2, hh = Math.max(2, Math.round(((h.s || 0) / hmax) * (Hh - 22))); return `<rect x="${x.toFixed(1)}" y="${Hh - hh}" width="${bw.toFixed(1)}" height="${hh}" rx="4" class="or-bar${h.m === "daily" ? " or-bar-daily" : ""}"><title>${esc((h.m === "daily" ? "Daily" : h.m) + " · " + h.d + " · " + h.s)}</title></rect><text x="${(x + bw / 2).toFixed(1)}" y="${Hh - hh - 6}" class="or-bar-v">${h.s | 0}</text>`; }).join("")}
          <text x="0" y="${Hh + 20}" class="or-bar-l">Oldest</text><text x="${W}" y="${Hh + 20}" class="or-bar-l" text-anchor="end">Latest</text>
        </svg>` : `<div class="or-empty or-sm">${ic("stats", 30)}<span>Play a round to start your history.</span></div>`;
      main.innerHTML = `<div class="or-wrap"><h1 class="or-h1">My stats</h1>
        <div class="or-tiles">
          <div class="or-stat">${ic("flame", 20)}<b>${streak}</b><span>Current streak</span></div>
          <div class="or-stat">${ic("trophy", 20)}<b>${s.best}</b><span>Best score</span></div>
          <div class="or-stat">${ic("play", 20)}<b>${s.games}</b><span>Games played</span></div>
          <div class="or-stat">${ic("stats", 20)}<b>${avg}</b><span>Average score</span></div>
          <div class="or-stat">${ic("star", 20)}<b>${s.maxStreak}</b><span>Longest streak</span></div>
        </div>
        ${s.bestAns ? `<section class="or-card or-bestcard or-t-${TIERS[s.bestAns.tier] ? s.bestAns.tier : "fair"}"><span class="or-badge">${ic("star", 16)}Best-ever answer</span><b>${esc(s.bestAns.a)}</b><span>${esc(s.bestAns.p)} · ${esc(TIERS[s.bestAns.tier] ? TIERS[s.bestAns.tier].name : "")} · +${s.bestAns.pts | 0}</span></section>` : ""}
        <section class="or-card"><h3 class="or-h3">Answers by tier</h3><div class="or-tbars">${TIER_ORDER.map((t) => `<div class="or-tbar-row or-t-${t}"><span class="or-tb-n">${esc(TIERS[t].name)}</span><span class="or-tb-track"><i style="width:${(((s.tiers[t] || 0) / tmax) * 100).toFixed(1)}%"></i></span><b>${s.tiers[t] || 0}</b></div>`).join("")}</div></section>
        <section class="or-card"><h3 class="or-h3">${hist.length === 1 ? "Your last round" : hist.length ? "Your last " + hist.length + " rounds" : "Your rounds"}</h3>${chart}${hist.length ? `<p class="or-dim or-legend"><i class="or-sw or-sw-d"></i>Daily <i class="or-sw"></i>Other modes</p>` : ""}</section>
      </div>`;
    };
    SCREENS.how = function () {
      main.innerHTML = `<div class="or-wrap or-how"><h1 class="or-h1">How to play</h1>
        <ol class="or-steps">
          <li>${ic("timer", 22)}<span><b>Seven prompts, 25 seconds each.</b> A short “get ready” count comes first — tap it to skip.</span></li>
          <li>${ic("pencil", 22)}<span><b>Type any right answer.</b> A wrong answer doesn't end the prompt: fix it and try again until the clock runs out. Skip when you're stuck.</span></li>
          <li>${ic("sparkle", 22)}<span><b>Rarer is better.</b> Every right answer scores, and answers few people would think of score the most. You can't reuse an answer in the same round.</span></li>
          <li>${ic("eye", 22)}<span><b>Watch out for the Bandwagon.</b> Some answers look clever but everybody gives them (think Liechtenstein for a landlocked country). They're right, but score low.</span></li>
          <li>${ic("calendar", 22)}<span><b>The Daily is the same for everyone</b> on a given date. Finish it each day to build a streak.</span></li>
        </ol>
        <section class="or-card"><h3 class="or-h3">Scoring</h3><div class="or-tiertable">${TIER_ORDER.map((t) => `<div class="or-tt-row or-t-${t}"><span class="or-pill or-t-${t}">${esc(TIERS[t].name)}</span><span class="or-tt-d">${esc({ oddly: "Almost nobody says this", gem: "A rare, lovely find", path: "Uncommon", fair: "A sensible pick", crowd: "One of the first answers people give", trap: "Looks clever, but it's everyone's go-to" }[t])}</span><b>+${TIERS[t].pts}</b></div>`).join("")}</div></section>
        <section class="or-card"><h3 class="or-h3">How answers are checked</h3><p class="or-p">Online, answers are looked up on Wikidata (is it really a fruit? a dog breed?) and rated by how widely they're covered, how common the word is, and how often it's been picked on this device. Offline, each prompt has a built-in answer list. Lookups are cached so repeats are instant.</p></section>
      </div>`;
    };
    SCREENS.settings = function () {
      const own = entitled(), set = settings(), tx = own ? txList().find((t) => t && t.id === store().unl.tx) : null;
      main.innerHTML = `<div class="or-wrap"><h1 class="or-h1">Settings</h1>
        <section class="or-card"><div class="or-set-row"><span class="or-set-ic">${ic("volume", 20)}</span><span class="or-set-t"><b>Sound effects</b><span>Short blips for right and wrong answers. Uses the system volume.</span></span><button class="or-switch" type="button" role="switch" aria-checked="${set.sound}" aria-label="Sound effects"><i></i></button></div></section>
        <section class="or-card"><div class="or-set-row"><span class="or-set-ic">${ic("cloud", 20)}</span><span class="or-set-t"><b>Answer engine</b><span>Online checks Wikidata live. Offline uses the built-in lists only.</span></span>
          <div class="or-seg" role="radiogroup" aria-label="Answer engine"><button type="button" role="radio" data-v="online" aria-checked="${set.engine === "online"}">Online</button><button type="button" role="radio" data-v="offline" aria-checked="${set.engine === "offline"}">Offline</button></div></div></section>
        <section class="or-card or-unl-card${own ? " or-owned" : ""}"><div class="or-set-row"><span class="or-set-ic">${ic("sparkle", 20)}</span><span class="or-set-t"><b>Oddly Right Unlimited</b><span>${own ? "Active — thanks! Purchased " + (tx ? new Date(tx.ts).toLocaleDateString() : "") + " for $" + PRICE.toFixed(2) + " (pretend)." : "Endless rounds, the full Archive, all packs, unlimited custom packs. $" + PRICE.toFixed(2) + " once."}</span></span></div>
          <div class="or-row or-unl-acts"></div><p class="or-fine">Pretend purchase — nothing is charged. A refund from the Bank's transaction history turns Unlimited off again.</p></section>
        <section class="or-card"><div class="or-set-row"><span class="or-set-ic">${ic("trash", 20)}</span><span class="or-set-t"><b>Reset</b><span>Clear your stats, streak, Daily history and saved answer lookups. Your custom packs and purchase stay.</span></span><button class="or-btn or-danger or-reset" type="button">Reset stats</button></div></section>
        <p class="or-dim or-about">Oddly Right · answers checked with Wikidata (CC0), word use from Datamuse, summaries from Wikipedia. Lookups send only your answer text — never anything about you.</p>
      </div>`;
      const sw = main.querySelector(".or-switch");
      sw.onclick = () => { set.sound = !set.sound; sw.setAttribute("aria-checked", set.sound); save(true); if (set.sound) { unlockAudio(); SFX.go(); } };
      main.querySelectorAll(".or-seg button").forEach((b) => (b.onclick = () => { set.engine = b.dataset.v; save(true); ENG.down = 0; emitEngine(); main.querySelectorAll(".or-seg button").forEach((x) => x.setAttribute("aria-checked", x === b)); paintTop(); }));
      const ua = main.querySelector(".or-unl-acts");
      if (!own) ua.appendChild(btn("Get Unlimited", "sparkle", "or-primary", () => upsell()));
      ua.appendChild(btn("Restore purchase", "refresh", "", () => { if (restorePurchase()) { toast("Purchase restored. Unlimited is on."); refresh(); } else { toast("No active Unlimited purchase was found."); refresh(); } }));
      main.querySelector(".or-reset").onclick = () => confirmSheet({ title: "Reset your stats?", body: "This clears games played, best scores, streaks, Daily history and cached lookups. It can't be undone.", ok: "Reset", danger: true, onOk: () => {
        const st = store(); st.stats = {}; st.daily = {}; st.archive = {}; st.counts = {}; st.cache = {}; st.dm = {}; st.wp = {}; delete st.cur; mem.clear(); save(true); store(); toast("Stats reset."); go("settings");
      } });
    };

    // =================================================================
    //  Keyboard, iPad keyboard, teardown
    // =================================================================
    const onKey = (e) => {
      if (closed || !root.contains(document.activeElement) && document.activeElement !== document.body) return;
      if (e.key === "Escape") { if (sheetEl) { e.preventDefault(); closeSheet(); } return; }
      if (screen === "play" && P.phase === "lead" && (e.key === "Enter" || e.key === " ") && document.activeElement !== E.input) { e.preventDefault(); endLead(); }
    };
    root.addEventListener("keydown", onKey);
    // Keep the answer box visible above the on-screen keyboard.
    const vv = window.visualViewport;
    function keepVisible() {
      if (closed || !E.input || document.activeElement !== E.input) return;
      later(() => {
        if (!E.input) return;
        const r = E.input.getBoundingClientRect(), bottom = vv ? vv.height + vv.offsetTop : innerHeight;
        if (r.bottom > bottom - 12 || r.top < 0) { try { E.input.scrollIntoView({ block: "center" }); } catch (e) {} }
      }, 320);
    }
    if (vv) vv.addEventListener("resize", keepVisible);
    // A floating taskbar can overlap the bottom of a maximized window: pad the content above it.
    let safeB = -1, fitT = 0;
    function fitSafe() {
      if (closed) return;
      let b = 0;
      try {
        const t = document.querySelector(".taskbar");
        if (t && t.offsetHeight && getComputedStyle(t).display !== "none") {
          const tr = t.getBoundingClientRect(), wr = root.getBoundingClientRect();
          if (tr.top > wr.top + 100 && tr.top < wr.bottom) b = clamp(Math.round(wr.bottom - tr.top), 0, 120);
        }
      } catch (e) {}
      if (b !== safeB) { safeB = b; root.style.setProperty("--or-safe-b", b + "px"); }
    }
    const onResize = () => { paintTop(); clearTimeout(fitT); fitT = setTimeout(fitSafe, 150); };
    window.addEventListener("resize", onResize);
    // Switching away (another iPad app, another tab) pauses the clock; it resumes on return.
    let visPaused = false;
    const onVis = () => {
      if (closed) return;
      if (document.hidden) { if (P.phase === "answer" && T.running) { pauseTimer(); visPaused = true; } }
      else if (visPaused) { visPaused = false; if (P.phase === "answer" && !P.expired) resumeTimer(); }
    };
    document.addEventListener("visibilitychange", onVis);

    function cleanup() {
      if (closed) return;
      try { forfeitOpen(); } catch (e) {}
      closed = true; P.phase = "idle";
      stopTimer(); clearInterval(screenTimer); clearTimeout(toastTimer); clearTimeout(P.leadT); clearTimeout(fitT);
      timers.forEach((t) => clearTimeout(t)); timers.clear();
      P.token++;
      abortAll();
      ENG.listeners.delete(onEngine);
      if (vv) vv.removeEventListener("resize", keepVisible);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
      root.removeEventListener("keydown", onKey);
      try { lastDebug = api.debug(); } catch (e) {}
      if (AC) { try { const r = AC.close(); if (r && r.catch) r.catch(() => {}); } catch (e) {} AC = null; }
      save(true);
      E = {}; R = null;
      if (inst === me) inst = null;
    }
    win.addEventListener("wm-cleanup", cleanup);

    const api = {
      win, go, back,
      get screen() { return screen; },
      startDaily: (replay) => startDaily(!!replay), startUnlimited, startArchive, startPack, startCustom,
      upsell, buy: () => buy(null), close: () => ref.close(),
      debug: () => ({ screen, phase: P.phase, timerLeft: Math.round(T.left), timerRunning: T.running, timerInterval: !!T.iv, busy: P.busy, round: R ? { mode: R.mode, i: R.i, n: R.prompts.length, score: R.score, prompts: R.prompts.map((p) => p.id) } : null, net: { inflight: NET.inflight, queued: NET.queue.length, requests: NET.requests }, engine: engineMode(), entitled: entitled(), closed, timers: timers.size }),
    };
    const me = { win, api, focus: () => { try { win.style.display = ""; ref.focus(); } catch (e) {} } };
    inst = me; lastDebug = null;
    go("home");
    fitSafe(); later(fitSafe, 400);
    return api;
  }

  // =====================================================================
  //  Registration: app, icon, Store listing (not installed by default)
  // =====================================================================
  window.AppRegistry = window.AppRegistry || {};
  AppRegistry.oddlyright = function () { return open(); };
  function register() {
    try {
      if (window.Icon && Icon.register) Icon.register("oddlyright", '<img src="assets/oddlyright.svg" alt="" draggable="false" style="width:100%;height:100%;object-fit:contain">');
      if (window.Catalog && Catalog.storeApps && !Catalog.storeApps.find((a) => a.id === "oddlyright")) {
        Catalog.storeApps.push({ id: "oddlyright", name: "Oddly Right", cat: "Games", price: 0, builtin: "oddlyright", iap: true,
          desc: "Name something right that nobody else thinks of. Type answers to prompts like “Name a fruit” — every right answer scores, and rarer ones score more. A new Daily every day, themed packs, an archive and your own custom prompts, checked live against Wikidata with built-in answers for offline play. Optional pretend in-app purchase: Oddly Right Unlimited." });
      }
    } catch (e) {}
  }
  register();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", register);

  window.OddlyRight = {
    open: () => open(),
    get state() { try { return JSON.parse(JSON.stringify(store())); } catch (e) { return null; } },
    get api() { return inst ? inst.api : null; },
    engine: {
      check: (promptId, answer, opts) => check(promptId, answer, opts),
      lookupClass: (text) => lookupClass(text),
      examples: (qid) => classExamples(qid),
      summary: (title) => summary(title),
      get mode() { return engineMode(); },
      get status() { return { mode: engineMode(), down: ENG.down, reason: ENG.reason, inflight: NET.inflight, queued: NET.queue.length, requests: NET.requests }; },
      reset: () => { ENG.down = 0; ENG.reason = ""; mem.clear(); emitEngine(); },
      query: (promptId, answer) => { const p = promptById(promptId); return p && p.w ? searchQuery([cleanForSearch(answer)]) : null; },
      // Uncached Wikidata-only verdict (for verification): { found, qid, label, sl } or { error }.
      lookupRaw: async (promptId, answer, ms) => { const p = promptById(promptId); if (!p || !p.w) return { error: "no-online-check" }; try { return await sparqlLookup(p.w, answer, clamp(+ms || LOOK_MS, 1000, 60000)); } catch (e) { return { error: String(e && e.code || e) }; } },
      norm, keyOf, variants,
    },
    prompts: () => PROMPTS.map((p) => ({ id: p.id, pack: p.pack, text: p.text, noun: p.noun, w: p.w, sizes: [p._l[0], p._l[1], p._l[2], p._l[3]].map((x) => (x ? x.split(",").length : 0)) })),
    packs: () => PACKS.map((p) => Object.assign({}, p)),
    dailyPrompts: (dk) => dailyPrompts(dk || todayKey()).map((p) => p.id),
    dayNum: (dk) => dayNum(dk || todayKey()),
    tiers: () => JSON.parse(JSON.stringify(TIERS)),
    entitled: () => entitled(),
    restorePurchase: () => restorePurchase(),
    exportPack: (pk) => exportPack(pk),
    importCode: (t) => importCode(t),
    debug: () => (inst ? inst.api.debug() : lastDebug),
  };
})();
