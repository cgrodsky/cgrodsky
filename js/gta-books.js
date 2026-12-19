// In-game books for the Harbor County bookstore and reader.
// Each book: pages keyed by id; a page has exactly one of next, choices or end.
window.GTA_BOOKS = [
  {
    id: "saltbone-secret",
    title: "The Saltbone Secret",
    author: "Marigold P. Wexley",
    color: "#1e3a8a",
    color2: "#f59e0b",
    emoji: "🗝️",
    motif: "waves",
    blurb: "A bottle on South Pier. A riddle from 1891. A TV treasure hunter with very shiny teeth. Can you and Dez find the Saltbone Hoard before Chet Valentine digs it up for the cameras?",
    price: 24,
    start: "p1",
    pages: {
      p1: {
        text: "Saturday morning on South Pier smells like sunscreen, fried dough and seagull opinions. You and your best friend Dez have been fishing for two hours and have caught exactly one thing: a sunburn.\n\n“I'm telling you,” Dez says, digging a granola bar out of his fourth pocket, “the fish can see us. They know.”\n\nThen your line goes tight. Not fish-tight. Heavy-tight. You reel and reel until something green and crusty thunks onto the boards: an old glass bottle, sealed with black wax, with a curl of yellow paper inside. Pressed into the wax is a tiny gull with its wings spread wide.",
        next: "p2",
      },
      p2: {
        text: "You crack the wax with your house key. The paper inside is stiff as a cracker and smells like the bottom of the sea. The handwriting is loopy and old-fashioned:\n\nWhere Old Town counts the hours long,\nclimb past the bell that sings its song.\nBehind the face that never sleeps,\nthe gull-marked tin my secret keeps.\n— H. Saltbone, 1891\n\nDez's granola bar falls out of his mouth. “Saltbone. Captain Hester Saltbone. The Saltbone Hoard! Every kid in Harbor County has heard the story. Nobody has ever found a single clue.”\n\nYou look at the paper. Then at each other. “Until now,” you both say.",
        next: "p3",
      },
      p3: {
        text: "A shiny silver van screeches to a stop at the end of the pier. On its side, in letters taller than you, it says CHET DIGS DEEP! above a picture of a man with perfect teeth holding a shovel like a trophy.\n\nThe real Chet Valentine hops out. His hair does not move in the wind. Behind him lumbers an enormous cameraman in a bucket hat, who gives you a small, shy wave.\n\n“Kids!” Chet beams. “My drone saw you pull up something old and wonderful. I'll give you one hundred dollars for that bottle. Cash. Right now. What do you say?”\n\nDez makes a tiny squeak. A hundred dollars is a lot of granola bars.",
        choices: [["Take the hundred dollars", "sell1"], ["Grab the bottle and run!", "run1"], ["Say it's just a soda bottle", "bluff1"]],
      },
      sell1: {
        text: "“Deal,” you say, and Chet presses five crisp twenty-dollar bills into your hand. He holds the bottle up to the sun like it's an Olympic gold medal.\n\n“Moose! Are you getting this?” The giant cameraman nods. Chet reads the note for the camera, very dramatically, then frowns. “Old Town counts the hours? What does that mean? Is Old Town a person? Does he owe us money?”\n\nDez leans close and whispers, “Please tell me you memorized it.”\n\nYou did. You read it nine times on the way up the pier. The bottle is gone, but the riddle is still in your head, safe as a sock in a drawer.",
        choices: [["Follow Chet secretly", "sell2"], ["Go spend the cash at East Market", "sell4"]],
      },
      sell2: {
        text: "Following someone secretly is harder than it looks in movies. You hide behind a newspaper (upside down), a mailbox (too small) and a very confused man selling balloons (he charges you a dollar).\n\nLuckily, Chet is not hard to follow. He drives his giant silver van at exactly the speed limit while singing loudly with the windows down. You and Dez pedal your bikes behind him through Downtown, past the bank and the bakery, and up the cobblestone streets into Old Town.\n\nThe van parks in front of the Old Town clock tower. Chet steps out, looks up, and up, and up. His perfect smile wobbles.",
        next: "sell3",
      },
      sell3: {
        text: "“That's a lot of stairs,” Chet says. “Moose, how many stairs is that?”\n\n“Two hundred twelve, boss. It's on the sign.”\n\nChet climbs exactly eleven of them, grabs the railing with both hands, and freezes. “I'm fine. I'm totally fine. I'm just… enjoying this step. For a while.” His phone rings and he starts arguing with somebody named Brad about ratings.\n\nWhile he's busy, you and Dez tiptoe past him. Moose sees you. You freeze. The big man looks at you for a long moment, then winks and goes back to filming a pigeon.\n\nYou slip by and start climbing as fast as your legs allow.",
        next: "T1",
      },
      sell4: {
        text: "East Market on a Saturday is a maze of striped tents, sizzling grills and people shouting prices like they're in an opera. With one hundred dollars in your pocket, you feel like a king. A very sticky king.\n\nYou buy two lemon-ice slushies, a kite shaped like a squid, a hat shaped like a lobster, and a hermit crab with a tiny painted shell. You name him Admiral Pinchington. Dez buys a jar of the spiciest pickles in Harbor County, eats one, and has to lie down under a table for ten minutes.\n\nIt is, honestly, a wonderful afternoon.",
        next: "end_sold",
      },
      end_sold: {
        text: "That evening you're on your porch in your lobster hat when the news comes on. BREAKING: TV treasure hunter Chet Valentine is stuck halfway up the Old Town clock tower. He has been hugging the railing for six hours. A fire truck ladder finally brings him down while a crowd cheers and somebody sells popcorn.\n\n“I was close!” Chet tells the reporters. “I could feel it!” He never solves the riddle. Nobody does.\n\nAdmiral Pinchington clicks his claws. Dez sends you a text: one pickle emoji and the word NEVER AGAIN.\n\nThe Saltbone Hoard is still out there. You still know the riddle by heart. Maybe tomorrow. Or maybe after you fly the squid kite. Treasure can wait one more day.",
        end: "funny",
      },
      run1: {
        text: "You snatch the bottle off the boards and RUN. Dez is right behind you, granola crumbs flying like confetti.\n\n“Hey!” Chet shouts. “Moose! Get them! Gently! We're on camera!”\n\nThe giant cameraman starts jogging after you. For someone so big, he is surprisingly fast, but he keeps stopping to say “Sorry! Excuse me! So sorry!” to everyone he passes. You zigzag around a family of tourists, leap a coiled rope, and race off the end of South Pier.\n\nAhead of you is East Market, the busiest, loudest, most confusing place in Harbor County. The perfect place to disappear.",
        next: "run2",
      },
      run2: {
        text: "East Market swallows you whole. Striped tents. Hanging lanterns. A man juggling pineapples. A lady selling forty kinds of hot sauce, including one called Regret.\n\nYou duck under a banner and look back. Moose's bucket hat is bobbing above the crowd like a buoy, heading straight for you. Behind him, Chet is shouting into his phone, “I want the drone up! Get the drone up!”\n\nTo your left is Mrs. Paloma's fish stall, piled high with ice and glaring fish. To your right, the green Old Town trolley is clanging its bell, about to pull away.",
        choices: [["Dive under the fish stall", "run3a"], ["Jump on the Old Town trolley", "run3b"]],
      },
      run3a: {
        text: "You dive under the fish stall's tablecloth and Dez dives in after you. It is cold under here. It is wet under here. A giant tuna on the ice above stares down at you through a gap with one round, judgy eye.\n\nBig boots stop right beside the stall. You hold your breath. Dez holds his nose.\n\n“See any kids, Moose?” Chet's voice calls from far off.\n\nThere's a pause. Then Moose says, loudly and clearly, “Nope! No kids here, boss! Definitely no kids under any fish!” And the boots walk away.\n\nDez stares at you. “Did the giant just… help us?”",
        next: "run4",
      },
      run4: {
        text: "The tablecloth flips up. Mrs. Paloma, the fish lady, is looking down at you with her hands on her hips and a squid draped over one shoulder like a scarf.\n\n“You two are hiding from that TV fellow,” she says. “Good. He tried to film my shrimp without permission.” She spots the bottle and its gull-shaped wax, and her eyebrows shoot up. “Well, well. Saltbone's gull. You need Odessa Finch. Bookshop in Old Town, next to the clock tower. She knows more about Captain Saltbone than anyone alive.”\n\nShe hands you each a free fish-shaped cookie. “Go out the back. And don't tell anyone I'm nice.”",
        next: "a1",
      },
      run3b: {
        text: "You sprint for the trolley and leap aboard just as it lurches forward. Dez lands half on the step and half on a very surprised grandpa. “Sorry! Sorry, sir! Lovely hat!”\n\nThe trolley clangs up the hill toward Old Town. Behind you, Chet's silver van tries to follow, but it gets stuck behind the North End Senior Kazoo Marching Band, forty grandparents in matching sweaters playing a very slow song. Chet honks. The band plays louder.\n\nThe trolley stops in Old Town Square, right in front of a crooked little shop with a painted sign: FINCH & FEATHER USED BOOKS. The old clock tower looms above it like a lighthouse made of bricks.",
        next: "a1",
      },
      bluff1: {
        text: "“This?” you say, holding up the bottle. “Oh, it's just an old soda bottle.”\n\n“Yes,” says Dez, nodding way too hard. “Soda. I love soda. The bubbles. The… flavor. Yum. Soda.”\n\nChet squints. Moose, behind him, looks like he is trying very hard not to laugh. Finally Chet flicks you a glittery business card. “When you're ready to be famous, call me. Every star needs a sidekick.” He climbs back into his van and zooms off.\n\nYou look at Dez. “Yum? Soda?”\n\n“I panicked!” He points at the riddle. “So what now? Do we ask a grown-up, or do we crack this ourselves?”",
        choices: [["Ask Mrs. Finch at the bookshop", "a1"], ["Crack it yourselves", "b1"]],
      },
      a1: {
        text: "A bell tinkles as you push open the door of Finch & Feather Used Books. The shop is a canyon of books, stacked to the ceiling and leaning in every direction. A fat orange cat named Pudding is asleep on the encyclopedias. A purple scooter is parked, for some reason, inside the shop.\n\nMrs. Odessa Finch is about eighty years old and about four feet tall. Her reading glasses hang on a chain of tiny silver fish. When you show her the paper, she doesn't say anything at all for a long moment.\n\nThen she whispers, “Oh, my stars,” and sits down very suddenly on a stack of cookbooks.",
        next: "a2",
      },
      a2: {
        text: "“In 1891,” Mrs. Finch says, “the town saved up a fortune in gold to build Harbor County's first lifeboat station. Then the mayor, a slippery man named Ambrose Grubb, stole it all. Captain Hester Saltbone sailed after him in a storm and stole it right back.”\n\n“So she was a hero,” you say.\n\n“She was going to return it. But her ship, the Gull's Promise, sank that same winter. Saltbone was never seen again. Grubb told everyone she was the thief, and people believed him.” Mrs. Finch taps the paper. “And ever since that winter, on stormy nights, folks have seen a lantern moving in the old West Docks lighthouse. They call her the Lantern Lady.”",
        next: "a3",
      },
      a3: {
        text: "Mrs. Finch reads the riddle again and points out the window. “Where Old Town counts the hours. That's the clock tower, built in 1889. Captain Saltbone paid for its bell herself.”\n\nShe rummages in a drawer full of string, keys and one rubber duck, and pulls out a little silver flashlight. “Take this. Old towers are dark. And write down my number.”\n\nAt the door she grabs your sleeve. Her eyes are bright. “If you find it, remember: that gold was always meant for the people of Harbor County. Saltbone kept it safe for a hundred and thirty years. Don't let anyone grab it for themselves.”",
        next: "T1",
      },
      b1: {
        text: "“We don't need grown-ups,” Dez announces, sitting on a bench. “We need snacks and brains. I've got snacks. You've got… well, you've got some brains.”\n\n“Thanks.”\n\n“Okay. Where Old Town counts the hours long.” Dez snaps his fingers. “The big digital clock on the Harbor County Bank! Downtown! It counts the hours AND the temperature. That's double counting.”\n\n“The riddle says climb past the bell,” you point out. “Does the bank have a bell?”\n\n“Maybe a secret bell,” Dez says. “A bank bell. For emergencies.” He's already getting on his bike.",
        choices: [["Check the Downtown bank clock", "b2"], ["Go to the Old Town clock tower", "T1"]],
      },
      b2: {
        text: "The Harbor County Bank is all glass and marble and seriousness. The giant digital clock over the door says 11:41 and 72 degrees. There is no bell. There is, however, a security guard.\n\nHis name tag says LYLE PETTIBONE. He has a mustache that looks like it lifts weights. He watches you peer behind a potted plant, tap on a wall, and press your ear to a pillar.\n\n“Excuse me,” he says. “Are you two planning to rob this bank?”\n\n“No!” you both shout.\n\nMr. Pettibone nods slowly. “Good.” He holds out a jar. “Lollipop?”",
        next: "b3",
      },
      b3: {
        text: "You explain about the riddle, sort of, without mentioning treasure. Mr. Pettibone strokes his mighty mustache.\n\n“This clock's from 1998,” he says. “If you want old, and you want a bell, you want the Old Town clock tower. That bell is so loud it rattles my teeth from down here. Every day at noon. I hate it.” He pauses. “But it is a very good bell.”\n\nAs you leave, you spot a silver van with CHET DIGS DEEP painted on the side, cruising slowly past the bank. A little drone is buzzing above it like a robot mosquito.\n\n“Old Town,” you say. “Now. Fast.”",
        next: "T1",
      },
      T1: {
        text: "The Old Town clock tower leans just slightly to one side, as if it's listening to the gossip in the square below. A sign by the door says: 212 STEPS. NO RUNNING. NO YODELING.\n\nYou climb. And climb. Dez counts out loud until step sixty, then switches to wheezing. The stairs spiral up through dusty beams of sunlight, past little windows where pigeons stare at you like you owe them money.\n\nAt the very top is a small wooden room. On one side hangs the great bronze bell, big enough to hide two kids. On the other glows the back of the enormous clock face, like a moon made of paper.",
        next: "T2",
      },
      T2: {
        text: "Through the glowing face you can see the giant iron hands from behind. The minute hand is creeping toward the twelve. It is 11:58.\n\n“Behind the face that never sleeps,” you whisper. You sweep your flashlight along the wall beneath the clock. There! A gull carved into a wooden beam, wings spread, exactly like the one on the wax. Just above it is a gap between the turning gears, barely big enough for an arm.\n\n“It's almost noon,” Dez says, staring at the bell. “You know what happens at noon, right? BONG. Twelve times. Our brains will turn into pudding.”",
        choices: [["Reach in behind the gears now", "T3"], ["Cover your ears and wait", "T4"]],
      },
      T3: {
        text: "You slide your arm into the gap. The gears are huge and slow and they smell like a hundred years of oil. Click. Click. Click. Your fingers brush something cold and smooth. A tin box! You wiggle it loose.\n\nCLUNK. The biggest gear lurches forward. You yank your arm out with the tin just in time, but Dez, who was leaning in to watch, drops his peanut butter sandwich into the machine. The gears chew it up with a sad, sticky crunch.\n\n“My sandwich,” Dez whispers.\n\nThen the clock strikes noon. BONG! You both clap your hands over your ears as the whole tower shakes like a giant sneezing.",
        next: "T5",
      },
      T4: {
        text: "You press yourselves against the far wall and jam your fingers in your ears. The minute hand clicks onto the twelve.\n\nBONG!\n\nThe floor shudders. Dust rains from the rafters. Pigeons explode out of every window. BONG! BONG! Dez is yelling something, but you can't hear a word of it. It looks like it might be “PUDDING!”\n\nOn the twelfth and final BONG, a brick right below the carved gull wiggles, slides, and drops out of the wall. Behind it, wedged in the gap, sits a small tin box.\n\n“She knew,” you say, amazed. “Saltbone knew the bell would shake it loose for whoever was patient enough to wait.”",
        next: "T5",
      },
      T5: {
        text: "The tin has a gull scratched into its lid. Inside, wrapped in oilcloth, is a second note, and a tiny ink drawing of a lighthouse with a gull-shaped hole beside its door.\n\nTwo roads lead to the Keeper's light:\nthe Eye on the Hill that drinks the night,\nor the Mouth by the sea where my boot-prints lie.\nFind the gull with no feathers. She'll show you why.\n\n“The Keeper's light,” you say. “That's the old lighthouse at the West Docks!”\n\nDez is nodding fast. “And the Eye on the Hill has to be the Hilltop Observatory. The Mouth by the sea… Gull Rock! The sea cave at Harbor Beach!”",
        next: "T6",
      },
      T6: {
        text: "Something buzzes outside the little window. A drone is hovering there, its camera pointed right at you. On its side is a sparkly sticker: CHET DIGS DEEP!\n\nYou slap the note against your chest. Dez sticks out his tongue at the camera, which doesn't help but feels good. The drone tilts, almost like it's laughing, and zooms away over the rooftops.\n\n“He's going to follow us everywhere,” Dez groans.\n\n“Then we pick a road and we move fast,” you say. You look out over Harbor County: the white dome of the observatory on the hill to the north, and the long gold curve of the beach to the south.",
        choices: [["The Eye on the Hill", "H1"], ["The Mouth by the sea", "S1"]],
      },
      H1: {
        text: "Hilltop Road is the steepest street in Harbor County. Halfway up, Dez gets off his bike and pushes it, muttering that hills are a scam. At the top, past the big old mansions, the Hilltop Observatory sits like a giant white egg waiting to hatch.\n\nA sign on the door says OPEN AT SUNSET. A woman in a lab coat and star-patterned socks is watering a row of cactuses. “We're closed,” she says without looking up. “Stars are nocturnal. Come back at sunset.” She goes inside and shuts the door.\n\nYou notice a side door around the corner. It's open just a crack.",
        choices: [["Come back at sunset", "H2"], ["Sneak in the side door", "H5"]],
      },
      H2: {
        text: "You settle in at Hilltop Park to wait. From up here you can see all of Harbor County: the airport with its blinking runway, the beach, the busy cranes of the West Docks, and, at the very end of a stone jetty, the old lighthouse. White. Peeling. Dark for fifty years.\n\nDez shares his emergency crackers. Then his second emergency crackers.\n\nThen you hear it. Bzzzzz. The CHET DIGS DEEP drone is hovering over the park, slowly turning, searching. Nearby is the entrance to the famous Hilltop Hedge Maze, where people have been getting lost on purpose for a hundred years.",
        choices: [["Lose the drone in the maze", "H2b"], ["Ignore it and keep waiting", "H3"]],
      },
      H2b: {
        text: "You dash into the hedge maze. Left. Right. Left. Dead end. Right. Dead end. A different dead end that looks exactly like the first dead end.\n\nThe drone follows you in, buzzing low between the green walls. Left. Right. It's getting confused too. You duck under a gap in the hedge. The drone does not duck. It bonks into a hedge, spins in a circle, and plops straight into the stone fountain at the center of the maze with a gloomy little sploosh.\n\nIt takes you forty minutes to find your way out. By then the sun is sinking, and the observatory's great dome is beginning to open like a sleepy eye.",
        next: "H3",
      },
      H3: {
        text: "At sunset, the observatory door swings open. The woman in the star socks blinks at you. “Oh! Visitors! Real ones!” She seems very pleased. “I'm Dr. Amara Okonjo. Usually it's just me and Gerald.”\n\nGerald turns out to be the telescope: a giant white tube pointing up through the open dome. Dr. Okonjo lets you look. Saturn floats in the eyepiece, small and perfect, with its rings tilted like a hat.\n\n“Whoa,” you breathe.\n\n“I know,” Dr. Okonjo says softly. “I've looked at it ten thousand times, and it still makes me say whoa.” She smiles. “Now. What are you two really doing here?”",
        next: "H4",
      },
      H4: {
        text: "You decide to trust her. You show her the riddle. When she reads the Eye on the Hill that drinks the night, she goes very still.\n\nShe leads you to a glass case in the corner. Inside is an old brass telescope, green with age, mounted on a heavy iron stand. A little card says: DONATED 1891 BY A SHIP'S CAPTAIN WHO WISHED TO REMAIN ANONYMOUS.\n\nOn the brass tube, so small you'd never notice it unless you were looking, is a tiny engraved gull.\n\n“I've wondered about that bird for twenty years,” Dr. Okonjo murmurs.",
        choices: [["Ask about the Lantern Lady", "H8"], ["Look through the old telescope", "H9"]],
      },
      H5: {
        text: "You slip through the side door into a dark hallway lined with posters of planets. Your sneakers squeak on the floor. Dez's stomach growls so loudly it echoes.\n\nThe hallway opens into the dome room. It's huge and shadowy, with a giant white telescope pointing up at the closed roof. Against the wall is a control panel covered in switches, dials and blinking lights.\n\nDez leans on it to catch his breath.\n\nGRRRRRRRRRRIIIND. The entire dome begins to turn above you, slowly, with a sound like a giant clearing its throat. Footsteps hurry down the hall toward the room.",
        next: "H6",
      },
      H6: {
        text: "“Oh no oh no oh no,” Dez whispers, slapping at switches. The dome keeps turning. The footsteps are getting closer.\n\nYou look around wildly. There's a tall wooden cabinet in the corner, big enough for two kids if they don't mind elbows in their faces. And in the middle of the control panel, under a little plastic cover, is a large red button. Large red buttons usually stop things. That's what they're for. Probably.\n\n“Pick!” Dez squeaks.",
        choices: [["Hide in the big cabinet", "H7"], ["Press the big red button", "end_dome"]],
      },
      end_dome: {
        text: "You flip up the cover and smack the big red button.\n\nIt does not stop the dome. It starts the Planetarium Show, at full volume, through speakers aimed out across all of Hilltop. A deep voice booms over the mansions: “THE UNIVERSE… IS VERY… BIG.” Every dog on the hill starts howling along. Somebody's car alarm joins in.\n\nYour parents are called. You are grounded for a week. But Dr. Okonjo, after she stops laughing, invites you both to join her Junior Astronomy Club. Three months later, you spot a brand-new comet through Gerald the telescope, and the official name is Comet Big Red Button.\n\nYou never find the Saltbone Hoard. But you did find a comet, which is honestly pretty great.",
        end: "funny",
      },
      H7: {
        text: "You and Dez cram into the cabinet and pull the door shut. It is dark and smells like mothballs. Something cold and hard is jabbing you in the back. You feel around. It's a long brass tube on a heavy stand, wrapped in velvet: an old telescope.\n\nThe cabinet door swings open. A woman in a lab coat and star socks is standing there with a flashlight.\n\n“You know,” says Dr. Amara Okonjo, “most burglars don't hum.” Dez hums when he's nervous. You hadn't noticed. Then she sees the old telescope, and the riddle sticking out of your pocket, and her eyes go wide. “Wait. Is that Saltbone's gull?”",
        next: "H9",
      },
      H8: {
        text: "Dr. Okonjo pulls a battered notebook from her lab coat. “I'm a scientist. I don't believe in ghosts.” She flips it open. “But I do write down everything I see. And I have seen an unexplained light in the West Docks lighthouse forty-one times.”\n\nShe shows you the pages. Every entry is on a stormy night. Every entry says the same thing: Three blinks. Gold color. Then nothing.\n\n“The lighthouse has no electricity,” she says. “I checked. Twice.” She closes the notebook. “I have a theory, but it isn't very scientific.” She doesn't tell you what it is. Somehow that makes it spookier.",
        next: "H9",
      },
      H9: {
        text: "Dr. Okonjo lifts the old brass telescope onto its stand by the window. The tube is bolted in place, locked so it can only point one way. She lets you look first.\n\nThrough the old glass, wobbly and green, you see the West Docks lighthouse. Above its door, carved in stone, is a gull with its wings spread.\n\n“It's aimed at the lighthouse,” you whisper. “It's always been aimed at the lighthouse.”\n\nAnd then, as you watch, a soft gold glow flickers in the lighthouse's lamp room. Once. Twice. Three times. Then it's gone. The back of your neck prickles like you've walked through a spiderweb.",
        next: "H10",
      },
      H10: {
        text: "“Look,” Dez says. The eyepiece of the old telescope has a cap, and the cap is shaped like a gull. Dr. Okonjo unscrews it carefully. Something slides out of the tube and drops into your palm with a heavy little clink.\n\nIt's a brass gull, smooth and shiny and about the size of a cookie. No feathers are carved on it at all.\n\n“The gull with no feathers,” you breathe.\n\nDr. Okonjo folds your fingers around it. “Take it. It was never really ours. I think it's been waiting a long time for somebody to come and look.”",
        next: "H11",
      },
      H11: {
        text: "When you step outside, the silver CHET DIGS DEEP van is parked by the cactuses. Chet hops out with a microphone. “Dr. Okonjo! Chet Valentine! Quick question about pirate treasure—”\n\n“You want to know about treasure?” Dr. Okonjo says, stepping between you and him. “Let me tell you about the rings of Saturn. They are made of ice. Billions of pieces. We'll start with the first ring. This will take about forty-five minutes.”\n\nChet's smile freezes. Moose, the giant cameraman, looks delighted and starts filming her instead.\n\nYou and Dez hop on your bikes and coast down Hilltop Road, wind roaring, all the way to the West Docks.",
        next: "L1",
      },
      S1: {
        text: "Harbor Beach is packed: volleyball games, screaming toddlers, an ice-cream truck playing a song with only three notes. At the far end of the beach, Gull Rock juts out of the water. It really does look like a giant stone gull's head, and its beak is wide open, a dark cave mouth with the sea sloshing in and out.\n\nSitting on a cooler near the rock is an old man with a white beard down to his belly. Around him, arranged in perfect rainbow order, are hundreds of lost flip-flops.\n\n“Gus Tidewell,” he says. “Tide's still high. Cave opens in forty minutes, stays open one hour. Not a minute more.”",
        choices: [["Wait for low tide with Gus", "S2"], ["Wade in right now", "S6"]],
      },
      S2: {
        text: "Gus pats the sand next to his cooler. “Smart. The sea doesn't care how brave you are.”\n\nWhile you wait, he tells you he's lived on this beach for fifty years, collecting every flip-flop the ocean steals. “Four thousand, one hundred and six. No matching pairs. The sea only takes lefts. Nobody knows why.”\n\nHe knows about Saltbone too. “Her bootprints are carved in the floor of that cave. Three of 'em near the entrance, spaced out like steps. When the water touches the third boot, you leave. You promise me.”\n\nYou promise. He gives you a flashlight shaped like a fish. “Light comes out the mouth. Very stylish.”",
        next: "S3",
      },
      S3: {
        text: "At last the water pulls back, hissing over the pebbles, and Gull Rock's mouth opens wide. You and Dez step inside.\n\nThe cave is cool and drippy and smells like a giant's sock drawer. Green algae glows faintly on the walls. Your fish flashlight lights up the floor, and there they are: bootprints carved into the stone, deep and old, three by the entrance and then more, marching off into the dark.\n\nYour footsteps echo. Plip. Plop. Plip. Then a faint sound drifts out of the darkness ahead. A long, low whisper.\n\nHurrrrrrry.",
        next: "S3b",
      },
      S3b: {
        text: "Dez grabs your arm so hard it leaves fingerprints. “Did the cave just talk?”\n\nYou listen. Hurrrrrry. It comes again, low and breathy. You make yourself shine the flashlight toward the sound. High on the wall is a small round hole, and wind is blowing through it from the outside. Every time a wave rolls in, the air whooshes through the hole and makes the sound.\n\n“It's just wind,” you say. Your voice only wobbles a little.\n\n“Wind that says hurry,” Dez says. “Wind with opinions.”\n\nAhead, the carved bootprints head left along the wall. To the right, something glitters in a shallow pool, like a handful of dropped stars.",
        next: "S4",
      },
      S4: {
        text: "You stand between the two paths. The bootprints march into a dark, narrow corner, where the wall looks cracked. The glittering pool shimmers in your flashlight, blue and green and gold. Something in it is moving.\n\nBehind you, the sea sighs at the cave entrance. You remember Gus's rule: when the water touches the third boot, you leave. Right now the water is far away. But it won't be forever.\n\n“Captain Saltbone wouldn't carve footprints for nothing,” you say.\n\n“But treasure glitters,” Dez points out. “That's, like, its whole thing.”",
        choices: [["Follow the carved bootprints", "S5"], ["Check out the glittering pool", "S9"]],
      },
      S5: {
        text: "The bootprints lead to a crack in the cave wall, just wide enough for a skinny kid to squeeze through sideways. You make it. Dez gets stuck.\n\n“Empty your pockets,” you tell him. Out come six granola bars, a yo-yo, a rubber chicken, a harmonica and a tiny stapler. “Why do you have a stapler?” “Why DON'T you have a stapler?” He squeezes through.\n\nOn the other side is a small round chamber, dry and silent. Your flashlight shows a picture carved into the far wall: a lighthouse, with a gull beside its door. Below it is a stone shelf, and on the shelf sits a little wooden box.",
        next: "S5b",
      },
      S5b: {
        text: "The box is swollen with age but opens easily. Inside, nestled in old, dry seaweed, is a brass gull the size of a cookie. Smooth and shiny. Not a single feather carved on it.\n\n“The gull with no feathers,” you whisper.\n\nUnder the box, scratched into the shelf in shaky letters, are a few words: The tide is a clock. Keep good time, friend.\n\nYou feel suddenly as if someone is standing right behind you, smiling. You turn around. There's nobody there, just the dark. But the chamber feels warm, not scary. Like a good secret has finally been told.\n\nThen, far away, you hear the sea getting louder.",
        next: "S8",
      },
      S6: {
        text: "“Forty minutes?” Dez says. “I can't wait forty minutes. I can't even wait for microwave popcorn.” You roll up your shorts and wade toward the cave mouth.\n\n“Your funeral,” Gus calls. “Well. Your wet socks.”\n\nThe water is freezing and waist-high in about four steps. A wave smacks into Dez and he goes under, then pops back up wearing a hat of seaweed. Another wave shoves you sideways. The cave mouth is a dark, sloshing throat. Inside, high on the wall, you can see a rocky ledge you might be able to climb onto.",
        choices: [["Turn back and wait for Gus", "S2"], ["Push on to the ledge", "S7"]],
      },
      S7: {
        text: "You fight through the waves, grab the rocky ledge and haul yourself up. Dez scrambles up beside you, spitting out seawater. You made it!\n\nThen you look back.\n\nA huge wave rolls in and fills the cave mouth completely, like a cork in a bottle. When it pulls back, another one comes right behind it. The tide isn't going out yet. You can't get back without being tumbled around like socks in a washing machine. Somewhere in the scramble, the riddle slipped out of your pocket. You watch it float away on the foam.\n\n“So,” Dez says, teeth chattering. “We live here now.”",
        next: "end_tide",
      },
      end_tide: {
        text: "Forty-five very cold minutes later, a lifeguard boat with flashing lights noses into the cave mouth. Gus is in the front of it, holding a bright orange left flip-flop like a flag.\n\n“The sea doesn't care how brave you are,” he says as they wrap you in shiny blankets. You nod. You'll never forget it.\n\nYour parents ban you from Harbor Beach for the rest of the summer. The riddle is gone, dissolved into soggy mush somewhere out in the harbor.\n\nBut as the boat putters back to shore, you look across the water at the West Docks. In the old dark lighthouse, a soft gold light blinks. Once. Twice. Three times. Like it's saying: Next time. Be patient. I'll wait.",
        end: "bad",
      },
      S9: {
        text: "The glittering pool is full of sea glass, smoothed by the waves into little jewels of green, blue and white. Tiny crabs scuttle everywhere. It's a whole crab city, with crab streets and crab traffic jams.\n\nIn the middle sits the biggest crab you have ever seen, as big as a dinner plate. Clutched in one claw is something shiny and gold. Something shaped exactly like a bird.\n\n“That crab,” Dez says slowly, “has our treasure.”\n\nThe crab looks at you. You look at the crab. Then it turns and scuttles sideways, very fast, toward a dark hole at the back of the cave.",
        choices: [["Chase that crab!", "S10"], ["Go back to the bootprints", "S5"]],
      },
      S10: {
        text: "You chase the crab. The crab is faster. Crabs, it turns out, are extremely fast when they don't want to give back your stuff. It vanishes into a hole in the rock and waves its empty claw at you from the darkness.\n\nDez kneels down. He unwraps a cheese cracker and holds it in front of the hole. “Okay, buddy. Let's make a deal.”\n\nA long pause. Then the crab pokes out, snatches the cracker, and leaves the shiny thing on the rock in its place. A brass gull, the size of a cookie. Smooth and bare. No feathers at all.\n\n“The gull with no feathers!” you whisper.\n\nDez sits back on his heels, glowing with pride. “Best trade of my entire life.”",
        next: "S8",
      },
      S8: {
        text: "Cold water swirls around your sneakers. The tide is coming back. You run, splashing, toward the entrance. The first carved bootprint is already underwater. The second one disappears as you leap over it.\n\nYou reach the third boot just as a wave slides over it, foamy and white. “Out, out, OUT!” You burst into the sunlight and stagger up the sand, soaked to the knees, the brass gull clutched in your fist.\n\nGus Tidewell is sitting on his cooler exactly where you left him. He checks his watch. “Fifty-eight minutes,” he says. “Cutting it close. But you kept your promise.” He almost smiles.",
        next: "S11",
      },
      S11: {
        text: "Bzzzzzzz. The CHET DIGS DEEP drone swoops down over the beach, camera pointed right at the brass gull in your hand. Down by the parking lot, you can see Chet's silver van and Chet himself, waving a remote control.\n\nGus sighs. He selects one flip-flop from his collection, a heavy green one, weighs it in his hand, and throws it like a champion. THWACK. The drone wobbles. Another flip-flop. THWACK. The drone spins away and lands gently in the back of the ice-cream truck.\n\n“Lighthouse is that way,” Gus says, pointing north along the shore. “Go on. The sun won't wait either.”",
        next: "L1",
      },
      L1: {
        text: "The sun is sinking behind the West Docks by the time you get there. The huge cargo cranes stand against the orange sky like metal giraffes. Stacks of shipping containers make a maze of red, blue and green.\n\nAt the very end of a long stone jetty stands the old lighthouse. Its white paint is peeling off in curls, and a faded red stripe winds around it like a candy cane that gave up. A rusty chain and a padlock the size of a sandwich hang across the door.\n\nYou walk out along the jetty. Waves slap the stones on both sides. A foghorn moans somewhere far out in the harbor, low and lonely.",
        next: "L1b",
      },
      L1b: {
        text: "Fog starts curling in off the water, thin and silvery, wrapping around your ankles. Up close, the lighthouse is taller than it looked, and much, much creepier.\n\nAbove the door, carved in stone, is a gull with its wings spread. And just below the rusty padlock, at exactly kid height, is a shallow hollow in the stone shaped like a little bird.\n\nYou take out the brass gull. Your hand is shaking, just a bit. You press it into the hollow.\n\nIt fits perfectly. Click. Something deep inside the wall goes clunk, clunk, CLUNK, and a narrow stone panel beside the door swings inward, breathing out cold, salty air.",
        next: "L2",
      },
      L2: {
        text: "You step inside, and your flashlight beam wobbles around a round stone room. Dust floats in the light. Old ropes hang on hooks. A calendar on the wall says 1974 and shows a picture of a very happy walrus.\n\nAn iron staircase spirals up into blackness, around and around, like the inside of a seashell. In the middle of the floor is a wooden trapdoor with a big iron ring for a handle. A gull is burned into its wood.\n\nDez looks up. Dez looks down. “Up is spooky,” he says. “Down is spooky. Pick your spooky.”",
        choices: [["Climb to the lamp room", "L3"], ["Open the trapdoor", "L10"]],
      },
      L3: {
        text: "The iron stairs ring under your feet. Clang. Clang. Clang. Ninety-nine steps, and the wind whistles through cracks in the walls the whole way up like it's trying to tell you something.\n\nAt the top is the lamp room, round and walled with glass. All of Harbor County is spread out below, its lights flicking on one by one in the dusk: the Ferris wheel on South Pier, the neon signs of Downtown, the blinking runway at the airport.\n\nIn the middle of the room stands the great lens, taller than you, made of hundreds of glass rings stacked like a giant crystal beehive.\n\nThen, slowly, all by itself, the lens begins to glow.",
        next: "L4",
      },
      L4: {
        text: "It's a soft, golden glow, like a candle seen through honey. It swells and fades, swells and fades, like something breathing. The air turns suddenly cold enough to see your breath.\n\nIn the curved glass of the lens, you see a reflection that shouldn't be there: an old-fashioned lantern, swinging gently, as if someone you can't see is holding it up to get a better look at you.\n\nDez's hand finds yours and squeezes. Neither of you is too cool for hand-holding right now.\n\n“Hello?” Dez whispers. “Please be a nice ghost. I have granola bars.”",
        choices: [["Say hello to the light", "L5"], ["Run back down the stairs!", "L4b"]],
      },
      L4b: {
        text: "You run. Dez runs faster. Ninety-nine steps go by in about nine seconds. On the last turn of the staircase, Dez's sneaker catches, and the two of you tumble down the final steps in a giggling, yelping heap at the bottom.\n\nYou lie there for a second, panting. You look up the spiral of stairs. The golden glow is gone. Everything is dark and quiet.\n\nThen you hear a slow creeeeeak.\n\nThe trapdoor in the floor is opening. By itself. It thumps open all the way and stays there, like an invitation.\n\n“Okay,” Dez says weakly. “The lighthouse wants us to go down. Very normal. Totally normal Saturday.”",
        next: "L10",
      },
      L5: {
        text: "You take a deep breath. “Um. Hello. We found your gull.”\n\nThe light blinks. Long, short, short. Short. Then more blinks, fast and steady.\n\n“That's Morse code!” Dez whispers. “I learned it in Sea Scouts!” He mouths the letters as they flash. “H… E… L… L… O. Hello!” The light keeps going. “G-O… D-O-W-N. Go down.” Then, quicker: “B-E… Q-U-I-C-K. T-H-E-Y… C-O-M-E.”\n\nThe glow fades away, gently, like someone turning down a lamp.\n\nDez lets out a long breath. “I would like to go home now,” he says. “But also I would like to do exactly what the ghost says.”",
        next: "L6",
      },
      L6: {
        text: "Through the glass of the lamp room you see headlights sweeping across the docks. A silver van screeches to a stop at the base of the jetty. CHET DIGS DEEP.\n\nChet jumps out with a shiny new shovel and a headlamp. Moose climbs out after him, carrying his camera like he'd rather be anywhere else. They start marching up the jetty toward the lighthouse.\n\n“They come,” Dez whispers. “The ghost was right.”\n\nYou notice an old brass pipe with a trumpet-shaped mouth coming out of the wall. A label says SPEAKING TUBE: LAMP ROOM TO GROUND. Keepers used it to talk to each other. An idea starts to grow in your head, wicked and wonderful.",
        choices: [["Set a spooky trap for Chet", "L7"], ["Hurry down to the trapdoor", "L10"]],
      },
      L7: {
        text: "You wait until you hear Chet squeeze through the stone panel below. “Hello-o? Kiiids? I know you're in here! Let's talk about a sidekick contract!”\n\nYou put your mouth to the speaking tube and make your voice as low and wobbly as possible. “CHEEEET… VALENTIIIINE…”\n\nThe voice booms out of a pipe right next to Chet's head. You hear a crash like a shovel being dropped.\n\n“I AM… THE LANTERN LAAADY,” you moan. Dez grabs the tube and adds, “LEAVE THIS PLAAACE. AND FLOSS YOUR TEEEETH.”\n\nThere is a scream so high it could shatter glass.",
        next: "L8",
      },
      L8: {
        text: "From the window you watch Chet Valentine sprint down the jetty faster than anyone has ever run on a jetty. His perfect hair is finally, completely ruined. He dives into his van and zooms away, honking all the way.\n\nBut Moose didn't run. He's still standing inside the door below. You hear his deep voice drift up the stairs.\n\n“I know it's you two up there. It's okay. I'm not with him anymore.” A pause. “I quit about four seconds ago.”\n\nYou and Dez look at each other. Then, slowly, you creep down the stairs.",
        next: "L9",
      },
      L9: {
        text: "Moose sits on an overturned bucket, which squeaks in protest. Up close he looks like a friendly bear in a bucket hat.\n\n“Real name's Maurice,” he says. “Everybody calls me Moose. I only took this job to film birds for nature shows. Then Chet told me he was going to sell your treasure to some rich guy with a yacht.” He shakes his head. “That's not right. My grandma always said that gold belonged to the whole town.”\n\nHe hands you his enormous flashlight. “I'm too big for tunnels. I'll guard the door in case Chet gets brave again. Which, honestly, could take a while.”\n\nYou thank him. Then you turn to the trapdoor.",
        next: "L10",
      },
      L10: {
        text: "Beneath the trapdoor, worn stone steps lead down into darkness. The air that rises up smells like seaweed and old secrets. You go down slowly, one step at a time, the flashlight beam bouncing off walls that glisten with damp.\n\nThirty steps. Forty. Water drips somewhere, plink, plink, like a slow clock. Somewhere far above you, the sea booms against the jetty, and the sound rolls through the rock like distant thunder.\n\nDez is humming again. You don't tell him to stop. Honestly, it helps.\n\nAt the bottom, the steps end in a long stone passage with an arched ceiling, carved by hand a very long time ago.",
        next: "L10b",
      },
      L10b: {
        text: "The passage runs for a while, then splits in two. Carved into the rock between the openings are two words, each with an arrow.\n\nThe left arrow says HARBOR. That tunnel slopes down, and you can hear water whispering somewhere inside it. Carved gulls fly along its walls.\n\nThe right arrow says COVE. That tunnel runs straight and level and disappears into darkness. A breeze blows out of it, which means it must go somewhere.\n\n“Cove,” Dez says. “What cove? There's no cove near the West Docks.”\n\n“There was in 1891,” you say. “Mrs. Finch's old maps show a little bay right where the…” You frown. You can't remember what's there now.",
        choices: [["Take the HARBOR tunnel", "L11"], ["Take the COVE tunnel", "A1"]],
      },
      A1: {
        text: "The COVE tunnel goes on and on. The walls change from carved stone to old brick to newer, smoother concrete. Someone has repaired this tunnel, long after Saltbone's time.\n\nThen the ground starts to tremble. A low rumble grows overhead, louder and louder, until dust sifts down from the ceiling and your teeth buzz. It sounds like a dragon clearing its throat directly above your head. Then it fades away into the distance.\n\nDez's eyes are huge. “What was THAT?”\n\nAnother rumble starts up. This time you recognize it. You'd know that sound anywhere.\n\n“That's a jet engine,” you say. “Dez. We're under the airport.”",
        next: "A2",
      },
      A2: {
        text: "The tunnel ends at an iron ladder bolted to the wall. At the top is a metal grate. You climb up, push hard, and the grate pops open with a clang.\n\nYou poke your head out into an enormous, brightly lit warehouse. Forklifts beep. Conveyor belts hum. And everywhere, stacked to the rafters, are wooden crates stenciled with big yellow letters: HARBOR COUNTY RUBBER DUCK RACE. 50,000 DUCKS. THIS SIDE UP.\n\nA worker in an orange vest is walking straight toward you, eyes on her clipboard. In about five seconds she's going to look up.",
        choices: [["Hide in a crate of ducks", "A3"], ["Find airport security", "A5"]],
      },
      A3: {
        text: "You and Dez scramble out of the hole and dive headfirst into an open crate. You land in a squeaky yellow ocean. Thousands of rubber ducks. SQUEAK. SQUEAK. SQUEAK. Every move you make is SQUEAK.\n\n“Stop squeaking!” you whisper.\n\n“I'm not squeaking, the ducks are squeaking!” SQUEAK.\n\nSomebody slaps the lid shut. Hammer, hammer, hammer. Then the whole crate lurches into the air, and you hear a forklift beeping. You're moving. Then you're on a truck. Then the truck is driving somewhere, bumping over speed bumps, while a radio plays a very cheerful song about sunshine.",
        next: "A4",
      },
      A4: {
        text: "The truck stops. Through a crack in the crate you see bright lights, a big crowd, and a banner: HARBOR COUNTY MIDNIGHT DUCK DROP! OPENING CEREMONY!\n\nThe mayor is giving a speech on a stage. Beside the stage is a huge, shallow splash pool, lit up blue, and a crane. The crane hook clanks onto your crate.\n\n“Oh no,” Dez says.\n\nUp you go. Higher. Higher. The mayor shouts, “Three! Two! One!” The crowd cheers. The crate tips, the lid pops open, and fifty thousand rubber ducks and two very surprised kids pour out in a squeaky yellow waterfall.",
        next: "end_ducks",
      },
      end_ducks: {
        text: "SPLOOSH. You land in knee-deep warm water in a tidal wave of ducks. You stand up with a duck on your head. Dez stands up with a duck in his mouth. Two thousand people go completely silent.\n\nThen someone starts clapping, and then everyone is cheering. Reporters swarm the pool. By morning, a video of the Duck Kids has been watched eleven million times.\n\nYour parents are not thrilled about the tunnel part. But the mayor gives you both medals for Most Enthusiastic Duck Spirit, and you get to ride on the parade float next year.\n\nYou never find the Saltbone Hoard. But Dez keeps the duck from his mouth. He names it Captain Squeak, and it's on his shelf to this day.",
        end: "funny",
      },
      A5: {
        text: "“Excuse me!” you call out. The worker in the orange vest jumps and drops her clipboard. Ten minutes later you're sitting in the security office, wrapped in airport blankets, eating airport pretzels.\n\nOfficer Bev Tran is tiny, calm, and has seen a lot of strange things in twenty years at Harbor County Airport. “Kids out of a hole in the floor,” she says, writing in her notebook. “That's a new one. That's going on the fridge.”\n\nYou tell her everything. You expect her to laugh. Instead, she taps her pen against her chin. “Saltbone's Cove,” she says. “Come with me. There's something you should see.”",
        next: "A5b",
      },
      A5b: {
        text: "Officer Bev drives you in a golf cart to the edge of the airport, where a small bronze plaque is set into a boulder by the fence. Nobody ever looks at it. It's covered in bird droppings and lichen.\n\nSITE OF SALTBONE'S COVE. FILLED IN 1952 TO BUILD HARBOR COUNTY AIRPORT. THE OLD SMUGGLERS' TUNNEL WAS SEALED AT THE HARBOR END.\n\n“Sealed at the harbor end,” you read. “But not at the lighthouse end.”\n\n“Which means,” Officer Bev says, “if there's anything down there, it's on the other path. The one you didn't take.” She checks her watch. “Hop in.”",
        next: "A6",
      },
      A6: {
        text: "Officer Bev drives the golf cart along the runway fence as a jet thunders overhead, wheels down, lights blazing. You feel the roar in your ribs.\n\n“My grandmother had a fishing boat,” she says over the noise. “Got caught in a terrible storm one night, lost in the fog. She said a gold light blinked three times from the old lighthouse and showed her the way home.” She glances at you. “I've never told anybody that. They'd think I was silly.”\n\nShe drops you at the jetty. “I'll be right here. One hour, then I radio the harbor patrol.” You run back down through the trapdoor. This time, you take the left tunnel.",
        next: "L11",
      },
      L11: {
        text: "The HARBOR tunnel slopes down and down. The walls are wet, and the carved gulls along them seem to fly ahead of you in the flashlight. The sound of water grows louder: the sea, somewhere very close on the other side of the rock.\n\nThe tunnel ends at a round stone door, as wide as a car tire, with no handle. Beside it stick out two iron levers. One is marked TIDE. The other is marked STORM. Above them, carved deep in the stone, is a riddle:\n\nI come twice a day, but I never stay.\nI swallow the sand and give it away.\nPull my name, and I'll open the way.",
        choices: [["Pull the TIDE lever", "L12"], ["Pull the STORM lever", "L11b"]],
      },
      L11b: {
        text: "You heave on the STORM lever. There's a click. Then the floor beneath you tilts like a slide at a water park.\n\n“NOOOO—” You both whoosh down a slimy stone chute, spin around a corner, and land SPLOOSH in a shallow, freezing pool of seawater. A startled crab clicks at you angrily and scuttles away.\n\nYou sit up, dripping. Dez has seaweed hanging off both ears like terrible earrings. There's an iron ladder in the corner leading back up.\n\n“Captain Saltbone,” Dez says, wringing out his shirt, “had a very weird sense of humor.”\n\nYou climb back up, squelching with every step, and pull the TIDE lever.",
        next: "L12",
      },
      L12: {
        text: "With a deep grinding rumble, the round stone door rolls sideways into the wall. Beyond it, a short passage leads to a chamber glowing faintly green with sea-algae light.\n\nThen you hear footsteps behind you. Fast ones. A headlamp beam swings across the tunnel walls.\n\n“Well, well, WELL!” Chet Valentine steps out of the dark. Somehow, he's found his way in. His hair is a disaster and there's mud on his shiny boots, but his smile is back. “Thank you SO much, kids. You did all the hard work. Now step aside and let a professional take it from here.”",
        choices: [["Hide and let Chet go first", "L13"], ["Stand up to Chet", "L16"]],
      },
      L13: {
        text: "You grab Dez and duck behind a stone pillar. Chet struts right past you into the passage. “Chet Valentine,” he announces to nobody, “about to make history!”\n\nHe steps onto a floor tile carved with a gull.\n\nWHUMP. The tile flips like a pancake. Chet drops through the floor with a yelp, and you hear a long, wet SPLORCH far below.\n\nYou creep to the edge and shine your flashlight down. Chet is sitting in a pit full of soft, slimy seaweed, about ten feet down, completely unhurt and completely furious.\n\n“I'M FINE!” he yells. “THIS IS FINE! THIS IS ALL PART OF THE SHOW!”\n\nYou step very, very carefully around the gull tiles.",
        next: "L14",
      },
      L14: {
        text: "The treasure chamber is round, and the ceiling sparkles with crystals that catch your light like a sky full of tiny stars. On a long stone shelf sit three chests.\n\nThe first is covered in gold, glittering and grand. The second is wrapped in silver, polished like a mirror. The third is plain, scratched wood with rope handles, like something you'd keep old socks in.\n\nCarved above them are three lines:\n\nGold for the greedy.\nSilver for the vain.\nPlain wood for the one who'll share what they gain.\n\nDez's flashlight trembles. “Only one of these is real, isn't it?”",
        choices: [["Open the gold chest", "L19"], ["Open the silver chest", "L20"], ["Open the plain wooden chest", "L15"]],
      },
      L19: {
        text: "The gold chest is so beautiful. Rubies glitter on its lid. How could the treasure be anywhere else? You lift the lid.\n\nIt's full of rocks. Ordinary gray rocks, painted gold, already flaking. On top lies a card in Saltbone's loopy handwriting: Greedy, greedy.\n\nCLICK. Behind you, the round stone door grinds shut. Somewhere, water begins to trickle. Then the flashlight flickers. And dies.\n\nIn the pitch black, Dez's voice says, very small, “I'd like to change my answer.”",
        next: "end_rocks",
      },
      end_rocks: {
        text: "The water only rises to your ankles. Saltbone wanted to teach you a lesson, not hurt you. But you sit on that cold stone shelf in the dark for hours, telling each other jokes to keep from being scared. Dez knows a lot of jokes. Most of them are about cheese.\n\nAt dawn, a soft gold glow appears in the tunnel and blinks three times. A minute later, you hear the harbor patrol's voices, following the light. They pull you out, wrap you in blankets, and drive you home to some very worried parents.\n\nWhen the grown-ups go back down, the tunnel is flooded to the ceiling. The other chests are lost under the sea.\n\nGold for the greedy, you think. She warned you.",
        end: "bad",
      },
      L20: {
        text: "The silver chest gleams. You lift the lid, and the first thing you see is… yourselves. The inside of the lid is a big, polished mirror. Two muddy, seaweedy kids stare back at you. Dez checks his hair.\n\nCarved into the mirror's frame: Admiring yourself, are you?\n\nInside the chest, there's no gold. Just a small tin box, painted with a very proud-looking fish. You open it. Inside is a folded paper in Saltbone's handwriting:\n\nCAPTAIN SALTBONE'S WORLD-FAMOUS HARBOR CHOWDER.\nThe Greatest Treasure of the Seven Seas.\n(Do NOT skip the bay leaf.)",
        next: "L20b",
      },
      L20b: {
        text: "That night, back in your kitchen, you decide to make it. Just to see. Dez chops the potatoes. You stir. Your dad, after hearing the whole story, makes you swear never to go in a tunnel again, then supervises the stove.\n\nThe kitchen fills with a smell so delicious that the neighbors knock on the door to ask what it is. You all take a spoonful at the same time.\n\nNobody says anything. Dez's eyes fill with happy tears. Your dad sits down slowly on a kitchen chair.\n\n“That,” your dad whispers, “is the best thing I have ever eaten.”",
        next: "end_chowder",
      },
      end_chowder: {
        text: "By the end of summer, Saltbone's Chowder Shack is the most popular stand on South Pier. The line stretches all the way to the Ferris wheel. Food critics drive in from three counties away. Mrs. Paloma supplies the clams and refuses to admit she's proud of you.\n\nYour best customer turns out to be Chet Valentine, who comes every single day, eats two bowls, and tells everyone he discovered the place.\n\nThe rest of the Saltbone Hoard is still down there somewhere, behind a door you never found again. But you donate a dollar from every bowl to the new lifeboat station fund. You figure Captain Saltbone would like that.\n\nAnd honestly? Have you TRIED this chowder?",
        end: "funny",
      },
      L15: {
        text: "You walk past the gold. Past the silver. You lift the rope handles of the plain wooden chest and open the lid.\n\nIt's full of small bundles wrapped in oilcloth. You unwrap one. Gold coins spill into your hands, heavy and bright and stamped with the year 1890. You unwrap another. More gold. The chest is packed with them, hundreds and hundreds, shining in your flashlight like a sunrise in a box.\n\nDez makes a sound you've never heard a human make. It's like a teakettle having a great day.\n\nOn top of the coins lies a leather book, soft with age, with a gull stamped on the cover.",
        next: "L15b",
      },
      L15b: {
        text: "It's Captain Saltbone's logbook. The last page is written in a rush, the ink splotchy:\n\nThe Harbor Fund is safe at last. Mayor Grubb's men are watching the docks, so I shall hide it here, behind my riddles, until the town can be trusted with it. If I do not return from this winter's storm, I beg whoever finds this: give it to the people of Harbor County. Build the lifeboat station. Keep the light burning.\n— Hester Saltbone\n\nYou read it out loud twice. Dez wipes his nose on his sleeve and pretends it's dust.\n\nBehind you, the tunnel fills with a soft, golden glow.",
        next: "L15c",
      },
      L15c: {
        text: "You turn around slowly. There's no one there, just the gentle gold light, floating at the mouth of the tunnel like a lantern held by an invisible hand.\n\nIt isn't scary anymore. It feels like being tucked in.\n\nThe light blinks. Dez reads it, his voice soft. “T-H-A-N-K… Y-O-U.”\n\nThen it drifts down the tunnel ahead of you, showing you the way out, and you follow it, carrying the logbook and as much gold as your pockets will hold. When you climb out of the trapdoor into the cool night air, the light floats up the lighthouse stairs and is gone.\n\nOutside, the whole jetty is lit with flashing blue lights.",
        next: "end_best",
      },
      end_best: {
        text: "It takes the harbor patrol two days to bring up every coin. The Saltbone Hoard is worth more than anyone can believe. The town votes, and the vote is unanimous: build a brand-new lifeboat station, fix up the old lighthouse, and open a free sailing school for kids, the Hester Saltbone Sea School.\n\nAt the grand opening, the mayor unveils a bronze plaque with your names and Dez's on it, right under Captain Saltbone's. Mrs. Finch from the Old Town bookshop cries into a handkerchief. Gus Tidewell, the beach's famous flip-flop collector, wears a matching pair for the first time in fifty years.\n\nOn the first stormy night of autumn, you look out your window toward the West Docks. In the newly painted lighthouse, a soft gold light blinks. Once. Twice. Three times.\n\nGoodnight, Captain, you whisper.",
        end: "best",
      },
      L16: {
        text: "You step out in front of the doorway and fold your arms. Your heart is pounding so hard you're pretty sure Chet can hear it.\n\n“No,” you say. “This treasure belongs to Harbor County. Captain Saltbone hid it for the whole town, not for your TV show.”\n\nChet laughs, a big fake TV laugh. “Kid, it's finders keepers. And as of right now, I'm the finder.” He takes a step toward you. Dez steps up beside you. Your knees are wobbly, but you don't move.\n\nChet stops. He looks at the two of you, then at the dark tunnel behind him. He frowns, as if he's doing some very difficult math.",
        choices: [["Offer Chet a deal", "L17"], ["Trick him with a fake clue", "L18"], ["Run back for help", "L21"]],
      },
      L17: {
        text: "“Here's the deal,” you say. “We go in together. You can film everything. But whatever we find goes to the town. All of it.”\n\nChet opens his mouth to argue. Then he closes it. You can practically see the gears in his head turning. “Two brave kids,” he says slowly. “A ghost legend. A treasure for the community. Tears. Hugs. Uplifting music.” His eyes go wide. “That's not a show. That's an AWARD-WINNING show.”\n\nHe sticks out his hand. You shake it. His hand is sweaty, but his grin looks almost real.\n\nHe pulls out his phone and starts filming. “Lead the way, partners.”",
        next: "L17b",
      },
      L17b: {
        text: "Chet steps on a gull tile and you yank him back just as it flips over a pit of seaweed. “Whoa,” he says, very quietly. “Okay. Thanks.”\n\nIn the treasure chamber, three chests sit on a stone shelf: gold, silver and plain wood. Chet lunges for the gold one. “Wait!” you shout, and point to the words carved above. Gold for the greedy. Silver for the vain. Plain wood for the one who'll share what they gain.\n\nChet slowly takes his hand off the gold chest. You open the plain wooden one. It's packed with gold coins, hundreds of them, and an old leather logbook.\n\nChet's camera hand is shaking. “Moose is going to be so mad he missed this.”",
        next: "end_tv",
      },
      end_tv: {
        text: "The episode is called CHET DIGS DEEP: THE SALTBONE HOARD. Chet edits it so it looks like he solved every riddle himself, with you and Dez as his plucky helpers.\n\nBut he forgot something. In every shot, the audience can see you working out the clues, while Chet stands in the background saying “Wow” and checking his hair. The internet notices. Within a week, people are calling it The Show Where The Kids Did Everything.\n\nThe gold goes to the town to build a new lifeboat station. The town gives you and Dez a finder's reward big enough for new bikes and a very large pizza party. And Chet, grumbling, starts a new show where he only follows kids who solve mysteries. It's his highest-rated season ever.",
        end: "good",
      },
      L18: {
        text: "You take a deep breath. “Okay, you win,” you say, and sigh dramatically. “The treasure isn't down here. This is a trick tunnel. The real treasure is up in the lamp room. Ninety-nine steps up. Behind the big lens. Saltbone wrote it in her logbook.”\n\nYou have never seen Saltbone's logbook. But Chet doesn't know that.\n\n“Ha!” he crows. “Too slow, kids!” He spins around and sprints back up the tunnel, his headlamp bobbing away into the dark. You hear him clanging up the iron stairs, yelling “NINETY-NINE STEPS, NO PROBLEM!” and then, faintly, “oh no, it's a lot of steps.”\n\nDez high-fives you so hard it stings. You turn back to the chamber.",
        next: "L14",
      },
      L21: {
        text: "“Dez,” you whisper. “Run.”\n\nYou both bolt past Chet before he can grab you, back up the tunnel, up the stone steps, out through the trapdoor and into the night air. You pull out your phone. One bar of signal. Your fingers shake as you call the Harbor Patrol, because when something is too big for two kids, the bravest move is getting a grown-up you can trust.\n\n“Hi. Um. We found Captain Saltbone's tunnel under the West Docks lighthouse. And Chet Valentine from TV is down there right now, about to take the town's treasure!”\n\nThere's a long pause. Then a calm voice says, “Stay right where you are. We're on our way.”",
        next: "L22",
      },
      L22: {
        text: "The cavalry arrives eleven minutes later: two harbor patrol boats with flashing lights, one police car, and an eighty-year-old woman on a purple scooter going a bit too fast down the jetty.\n\nMrs. Odessa Finch from the Old Town bookshop hops off and marches straight to the trapdoor. She listens to the harbor patrol radio every night, she explains, and she has been waiting her whole life to hear the word Saltbone on it. “Well?” she says to the officers. “Don't just stand there admiring my scooter.”\n\nThe officers climb down with powerful lights. You and Dez lead the way. Deep in the tunnel you hear a strange noise: a man's voice, echoing and very sad, saying “Help. Help. Please. I'm sorry. Help.”\n\nYou turn the last corner, and there's Chet.",
        next: "L22b",
      },
      L22b: {
        text: "Chet Valentine is sitting on a stone shelf in the treasure chamber, soaked to his knees. He's surrounded by three open chests. The gold one is full of painted rocks. The silver one has a mirror in its lid. A trickle of water is flowing across the floor.\n\n“The gold one was a trap!” Chet wails. “Who makes a gold chest a trap? That's so mean!”\n\nAbove the chests, carved in stone, it says: Gold for the greedy. Silver for the vain. Plain wood for the one who'll share what they gain.\n\nMrs. Finch walks past Chet, straight to the third chest, a plain wooden box with rope handles. She looks at you. “Would you like to do the honors?”",
        next: "end_finch",
      },
      end_finch: {
        text: "You lift the lid together, you and Dez and Mrs. Finch, all three hands on the old wood. Inside, wrapped in oilcloth, are hundreds and hundreds of gold coins, and a leather logbook stamped with a gull.\n\nChet is escorted out for trespassing. He's not in big trouble, but he has to do fifty hours of community service, which turns out to be cleaning seagull droppings off the lighthouse. He becomes very good at it.\n\nThe gold goes to the town, just as Captain Saltbone wanted. A new lifeboat station is built that winter. And Mrs. Finch puts the logbook in her shop window, with a little card in her own handwriting: Found by two brave kids who knew exactly when to ask for help. Which, she tells you, is the bravest thing of all.",
        end: "good",
      },
    },
  },
  {
    id: "star-whale-delivery",
    title: "The Star-Whale Delivery",
    author: "Orrin Vasquez-Bell",
    color: "#312e81",
    color2: "#22d3ee",
    emoji: "🚀",
    motif: "stars",
    blurb: "Your first solo delivery run. One humming box marked DO NOT OPEN. One very dramatic robot. What could possibly go wrong out past the Far Ring?",
    price: 16,
    start: "s1",
    pages: {
      s1: {
        text: "Kettle Station spins around the giant planet Brindle like a donut that got lost in space. You've lived here your whole life. You know which corridors smell like noodle soup, which air vents whistle, and exactly how far you can jump in the low-gravity gym (eleven feet, a station record for twelve-year-olds).\n\nYour Aunt Zuri runs Zip-Zap Deliveries out of Dock 9. This morning she's floating in her bunk with a bad case of space sniffles. Every time she sneezes, she shoots backward into the wall.\n\n“You'll have to take today's run,” she croaks. “Solo. You're ready.” AH-CHOO. Bonk. “Mostly ready. Take PLONK.”",
        next: "s2",
      },
      s2: {
        text: "PLONK is the ship's robot. He used to be a cleaning bot, so one of his arms is still a mop. He has a round head, two blinking blue eyes, and the soul of a soap opera actor.\n\n“A SOLO MISSION,” PLONK announces. “INTO THE COLD DARK VOID. WE WILL PROBABLY EXPLODE. I HAVE MOPPED THE FLOOR, SO AT LEAST WE WILL EXPLODE CLEAN.”\n\nThe cargo hold of your little shuttle, the Biscuit, holds two things. One is ten thousand socks for the laundromat on Moon Four. The other is a small silver box, warm to the touch, stamped in red: FRAGILE. DO NOT OPEN. DELIVER TO THE FAR RING.\n\nThe box is humming.",
        next: "s3",
      },
      s3: {
        text: "The docking clamps release with a clunk, and the Biscuit drifts out into space. You've practiced this a hundred times in the simulator, but the real thing is different. The stars don't twinkle out here. They just stare, sharp and bright and endless.\n\nBrindle fills half the window, swirling with bands of orange and cream, and its rings stretch away like a highway made of glitter. You punch in the course for the Far Ring, the outermost edge, a six-hour flight.\n\n“Course set,” you say, trying to sound like Aunt Zuri.\n\n“COURSE SET,” PLONK echoes. “I AM SO PROUD. I MAY LEAK.”",
        next: "s4",
      },
      s4: {
        text: "Two hours in, the humming from the cargo hold changes. It gets higher, then lower, then higher again, like a song. It's coming from the silver box.\n\nYou float back to the hold. The box is glowing now, a soft blue light leaking out of the seams. When you put your hand on it, the song gets louder and happier, almost like it knows you're there.\n\nPLONK wheels up behind you, his mop arm twitching. “THE BOX SAYS DO NOT OPEN. HOWEVER, THE BOX IS ALSO SINGING. I FIND THIS VERY CONFUSING.”\n\nYou chew your lip. Aunt Zuri's number one rule: never open the cargo.",
        choices: [["Peek inside the box", "s5"], ["Follow the rules. Don't open it.", "s8"]],
      },
      s5: {
        text: "You unclip the latches. Just a peek. Just to make sure nothing is broken.\n\nThe lid floats open, and out drifts a creature the size of a puppy. It's shaped like a whale, but it's made of something soft and see-through, like jelly full of light. Tiny stars swirl inside it. It has huge dark eyes and a little curly tail fin.\n\nIt looks at you. You look at it. Then it does a slow, happy somersault in the air and lets out a sound like someone playing a glass harmonica.\n\n“A BABY STAR-WHALE,” PLONK whispers. “I HAVE ONLY SEEN THEM IN DOCUMENTARIES. I AM GOING TO CRY. I CANNOT CRY. I WILL MOP INSTEAD.”",
        next: "s6",
      },
      s8: {
        text: "You leave the box alone and float back to the cockpit. Rules are rules.\n\nTwenty minutes later, the cockpit lights flicker. Then the reading lamp goes out. Then the dashboard screens dim, one by one, as if something is slowly drinking the light out of the ship.\n\n“CAPTAIN,” PLONK says. His eyes have gone very small. “SOMETHING IS EATING OUR PHOTONS.”\n\nIn the darkness behind you, you hear a soft, glassy sound, like a wet finger rubbed around the rim of a glass. Slowly, slowly, you turn around.",
        next: "s9",
      },
      s9: {
        text: "Floating in the doorway of the cockpit is a creature the size of a puppy, shaped like a whale but made of glowing jelly full of tiny swirling stars. The silver box drifts open behind it. It got out by itself.\n\nIt swims up to your reading lamp and slurps the last of the light out of the bulb like a milkshake. Then it burps. A little cloud of sparkles comes out.\n\nYou start laughing. You can't help it. The creature does a delighted somersault and sings a note like a glass harmonica.\n\n“A BABY STAR-WHALE,” PLONK whispers. “IT HAS EATEN THE LIGHTS. I WILL FORGIVE IT, BECAUSE IT IS ADORABLE.”",
        next: "s6",
      },
      s6: {
        text: "The baby star-whale nuzzles your cheek. It feels like a cool soap bubble. You decide its name is Noodle. It seems to agree, because it sings every time you say it.\n\nPLONK scans the shipping label with his eye beam. “DELIVER TO: BARON AUGUSTUS GLIMMERBACH. GLIMMERBACH GALACTIC MENAGERIE. FAR RING.” He pauses. “A MENAGERIE IS A ZOO. A PRIVATE ZOO. FOR RICH PEOPLE TO STARE AT RARE CREATURES IN TANKS.”\n\nNoodle curls up in your arms and hums sleepily.\n\nYou remember the documentaries. Star-whales live in huge families called pods, swimming through the storms of gas planets. A baby this small should be with its mother.",
        next: "s7",
      },
      s7: {
        text: "The Baron is paying Zip-Zap Deliveries a lot of money for this job. Enough to fix the Biscuit's wobbly left engine. Enough to buy Aunt Zuri some decent medicine. A delivery pilot delivers. That's the job.\n\nBut Noodle is looking at you with those huge dark eyes.\n\nPLONK clears his throat, which is impressive for a robot with no throat. “CAPTAIN. I AM ONLY A HUMBLE MOP. BUT I BELIEVE THIS IS WHAT HUMANS CALL A MORAL DILEMMA.”\n\nYou look out the window at the endless stars and make a decision.",
        choices: [["Deliver it. A job's a job.", "s20"], ["Find Noodle's family", "s10"]],
      },
      s10: {
        text: "“We're taking Noodle home,” you say. PLONK spins his head all the way around twice, which is what he does instead of cheering.\n\nBut where is home? You hold Noodle up to the ship's microphone, and Noodle, as if it understands, sings the longest, loveliest note yet. PLONK runs the sound through the ship's computer. “SEARCHING FOR MATCHING SONGS. SEARCHING. SEARCHING. FOUND!”\n\nOn the screen, a red dot blinks deep inside the Big Purple, a giant storm on Brindle's edge, close to the Far Ring. Something huge in there is singing the same song. Lots of somethings.\n\n“There's your family,” you tell Noodle. Noodle does six somersaults in a row.",
        next: "s11",
      },
      s11: {
        text: "There are two ways to reach the Big Purple. The short way cuts straight through the Hailstone Belt, a river of ice chunks tumbling through space, some as small as marbles and some as big as houses.\n\nThe long way loops around it, but it's so long you'll need to stop for fuel at the Floating Pancake, a famous diner on a rocky little moon.\n\n“THE SHORTCUT HAS A NINETY-ONE PERCENT CHANCE OF BEING TERRIFYING,” PLONK reports. “THE DINER HAS A NINETY-NINE PERCENT CHANCE OF PANCAKES.”\n\nYou check the fuel gauge. It's lower than you'd like.",
        choices: [["Shortcut through the Hailstone Belt", "s12"], ["Long way, stop at the diner", "s14"]],
      },
      s12: {
        text: "The Hailstone Belt glitters like a blizzard frozen in time. Then you fly into it, and it isn't frozen at all. Ice chunks tumble past, spinning, crashing into each other and bursting into sparkling dust.\n\nYou grip the controls. Left. Down. Hard right! A chunk the size of a bus skims over your roof with a sound like a giant dragging its fingernails across a chalkboard.\n\n“WE ARE GOING TO DIE,” PLONK says calmly. “I HAVE ACCEPTED IT. I HAVE WRITTEN A POEM. IT IS CALLED: DEATH BY ICE CUBE.”\n\nThen the ship's front lights flicker and fail. Noodle, it seems, got hungry again.",
        next: "s13",
      },
      s13: {
        text: "Darkness. Ice everywhere. You can't see a thing.\n\nThen Noodle swims to the front window and presses its little body against the glass. It begins to glow. Brighter. Brighter! All the light it has been eating comes pouring back out of it in a beam of pure blue, like a lighthouse made of whale.\n\nIn Noodle's light, every ice chunk sparkles and shows its edges. You can see a path, a twisty gap through the tumbling ice. You steer through it, down and around and through, until the Biscuit pops out the other side into open space.\n\nPLONK slowly lowers his mop. “I WILL NEED TO REWRITE MY POEM,” he says. “IT IS NOW CALLED: SAVED BY A SNACK-WHALE.”",
        next: "s16",
      },
      s14: {
        text: "The Floating Pancake is a dome-shaped diner on a lumpy moon, with a giant neon pancake on the roof that flips every ten seconds. Inside, robot waiters roll between the tables, and a tiny old woman named Grandma Pell runs the griddle with four mechanical arms.\n\nYou fuel up the Biscuit and order a stack of moon-berry pancakes. Noodle hides inside your hoodie, eating the light from the napkin dispenser's little lamp.\n\nThen the door hisses open. Two tall men in shiny gold suits walk in. On their jackets is a fancy G, the same G that was on Noodle's shipping label.\n\n“We're looking,” one of them says loudly, “for a delivery pilot. With a box.”",
        next: "s15",
      },
      s15: {
        text: "Grandma Pell gives you one look and nods toward the back door. Then she flips a pancake so high that it sticks to the ceiling right above the gold-suit men. Drip. Drip. Syrup lands on their perfect hair.\n\nPLONK sees his chance. He zooms between the tables with his mop arm whirling at top speed, and leaves behind him a floor so shiny and slippery that the gold-suit men can't take a single step. Their feet go out from under them, and they spin across the floor like two very angry hockey pucks.\n\n“MY BEST WORK!” PLONK shouts as you race out the back.\n\nYou blast off from the moon with your stomach full and your heart pounding.",
        next: "s16",
      },
      s16: {
        text: "The Big Purple fills your window, a storm bigger than Earth, swirling violet and pink, flickering with lightning. Noodle presses against the glass and sings and sings.\n\nThen a shadow falls across the Biscuit. A gigantic golden spaceship, shaped like a swan, glides in front of you and blocks your way.\n\nThe screen crackles on. A man with a curly mustache and a fur coat smiles at you. “Good afternoon, little pilot. I am Baron Glimmerbach. I believe you have my package.” His smile gets thinner. “Hand it over, and I'll pay you double. Refuse, and my tractor beam will simply take it.”",
        choices: [["Hand Noodle over", "s17"], ["Dump the sock cargo!", "s18"], ["Let Noodle sing", "s19"]],
      },
      s17: {
        text: "You look at the swan ship's huge glowing guns and tractor beam, and at the little Biscuit with its wobbly left engine. You're just a kid. What can you do?\n\nWith shaking hands, you put Noodle back in the silver box. Noodle doesn't fight. It just looks up at you with those huge dark eyes and sings one quiet note, so sad it makes your chest ache.\n\nA tractor beam pulls the box out through your airlock. A moment later, a ding: payment received. Double. More money than Zip-Zap Deliveries has ever made.\n\nThe golden swan glides away. PLONK says nothing at all, which is the worst sound he has ever made.",
        next: "end_zoo",
      },
      end_zoo: {
        text: "Back on Kettle Station, Aunt Zuri gets better and fixes the Biscuit's wobbly engine with the money. Everyone says you did a great job. You don't feel like you did a great job.\n\nAt night you look up videos of the Glimmerbach Galactic Menagerie. There's Noodle, in a glass tank, under bright lights, not singing.\n\nSo you start writing letters. To the Station Council. To the Brindle News. To the Interplanetary Wildlife Society. PLONK helps by mopping the stamps. It takes a whole year, and you never stop.\n\nThe letters are still going out. Some nights, you swear you can hear a glassy little song, very far away, waiting for you to keep your promise.",
        end: "bad",
      },
      s18: {
        text: "“PLONK!” you shout. “Open the cargo doors! All of them!”\n\n“BUT CAPTAIN, THE SOCKS—”\n\n“DUMP THE SOCKS!”\n\nThe cargo doors swing open, and ten thousand socks burst out into space in a gigantic woolly cloud. Striped socks. Spotted socks. Fuzzy socks with toes. They tumble straight toward the swan ship's engine vents, which suck them in like a vacuum cleaner.\n\nThe golden swan coughs. Sputters. Its engines start making a noise like a cat with a hairball. The tractor beam flickers and dies. On the screen, the Baron is shrieking, “WHAT IS HAPPENING? WHY DOES MY SHIP SMELL LIKE FEET?”",
        next: "s18b",
      },
      s18b: {
        text: "You zip around the sputtering swan and dive toward the Big Purple. Noodle leaps out of your arms and swims through the airlock you open for it, out into the swirling violet clouds.\n\nFor a moment, nothing. Then an enormous shape rises from the storm, a star-whale the size of a mountain, glowing with a billion swirling stars. Noodle swims straight to it and tucks itself under one gigantic fin.\n\nThe mother whale looks at your little ship. Then she sings. The song is so deep it shakes the Biscuit like a drum, and it fills your whole body with a feeling like the first day of summer.\n\nBehind you, the golden swan is still coughing out socks.",
        next: "end_socks",
      },
      end_socks: {
        text: "Baron Glimmerbach has to be towed home by a space-tow-truck, and his golden swan ship is never quite the same. It sheds socks for months. Every time he takes off, a few fly out of his engines. People across the system start calling him Baron Sockbach. He hates it.\n\nThe laundromat on Moon Four is less thrilled about losing ten thousand socks. You end up working there every Saturday for a month to pay them back, folding laundry with PLONK, who says it is the happiest month of his life.\n\nAnd sometimes, on clear nights, you see a sock drifting past Kettle Station's windows. You always wave at it. It reminds you of Noodle, safe and home.",
        end: "funny",
      },
      s19: {
        text: "You open the airlock between you and space, just a crack, with the force field holding the air in. Then you lift Noodle up to it.\n\n“Sing,” you whisper. “As loud as you can.”\n\nNoodle takes a breath, if star-whales breathe, and sings. It's not a little note this time. It's a huge note, a calling note, ringing out of the Biscuit into the purple storm.\n\nThe Baron laughs on the screen. “Charming. Now hand it—”\n\nThe storm answers.\n\nOut of the Big Purple rises a shape as big as a mountain. Then another. Then ten more. A whole pod of star-whales, glowing like galaxies, and they are all swimming straight toward you.",
        next: "s19b",
      },
      s19b: {
        text: "The star-whales circle the Baron's golden swan ship. They don't attack. They don't need to. The biggest one, the mother, simply opens her enormous mouth and drinks the light out of the swan. Every lamp, every screen, every glittering gold panel goes dark.\n\nIn the blackness, the Baron's voice squeaks over the radio. “Very well! Very well! Keep the tiny whale! I'm leaving! Somebody turn the lights on!”\n\nThe swan ship slinks away into space.\n\nYou open the airlock fully, and Noodle swims out into the storm. It does one last somersault in front of your window, then dives under its mother's fin, singing the happiest song you have ever heard.",
        next: "end_best",
      },
      end_best: {
        text: "The whales escort you all the way back to Kettle Station, singing the whole way. Everyone on the station crowds to the windows to watch. It's the most beautiful thing anyone has ever seen. Aunt Zuri cries, then sneezes, then bonks into a wall, then cries some more.\n\nThe Interplanetary Wildlife Society makes the Big Purple an official protected sanctuary, and Baron Glimmerbach has to release every creature from his Menagerie. Zip-Zap Deliveries is hired to carry them all home. You fly every single trip.\n\nAnd on every trip past the Far Ring, a small, glowing whale with a curly tail fin swims up to your window to say hello. It's getting bigger. It still sings when you say Noodle.",
        end: "best",
      },
      s20: {
        text: "“A job's a job,” you say, and your voice comes out smaller than you wanted. You put Noodle gently back in the silver box. It doesn't fight. It just keeps humming, softer now.\n\nThe Glimmerbach Galactic Menagerie sits at the edge of the Far Ring like a glittering golden soap bubble. Spotlights sweep across its dome. Holographic signs flash: SEE THE RAREST CREATURES IN THE GALAXY! GIFT SHOP OPEN!\n\nA golden docking arm reaches out and pulls the Biscuit in. PLONK has been very quiet for the last hour. He keeps polishing the same spot on the floor over and over.",
        next: "s21",
      },
      s21: {
        text: "Inside, the Menagerie is a long golden hallway lined with glass tanks. In one, a six-legged fuzzy thing curls in a ball in the corner. In another, a creature made of drifting crystal flakes hangs completely still. A bird with feathers like flames keeps trying to spread its wings, but the tank is too small.\n\nNone of them look happy. None of them look like they've ever been happy.\n\nAt the end of the hall is an empty tank, brand new, with a shiny sign already attached: BABY STAR-WHALE. EXTREMELY RARE. DO NOT TAP GLASS.\n\nInside the box in your arms, Noodle has stopped humming completely.",
        next: "s22",
      },
      s22: {
        text: "Baron Glimmerbach strides toward you in a fur coat, his curly mustache waxed into perfect spirals. “Ah, the delivery! Wonderful! Wonderful!” He snaps his fingers, and a gold card floats toward you. “Payment. Plus a generous tip. Now hand it over and run along.”\n\nYou look at the card. It's enough money to fix the Biscuit and a lot more.\n\nThen you look at PLONK. PLONK is looking at the control panel on the wall, the one labeled TANK LOCKS. His mop arm twitches. Very slowly, his blue eyes turn back to you, and he gives you the tiniest nod.",
        choices: [["Take the money and go", "s22b"], ["Free all the animals", "s23"]],
      },
      s22b: {
        text: "You hand over the box. The Baron's assistants carry it away to the empty tank, and you hear the lid open, and a faint glassy note of confusion.\n\nYou take the gold card and walk back down the long hallway past all the sad creatures. You don't look at them. You can't.\n\nThe Biscuit undocks. You fly home in silence. PLONK sits in the corner of the cockpit and doesn't make a single dramatic announcement the whole way back, not even when you hit a little bump of space dust. He just sits there, holding his mop.",
        next: "end_zoo",
      },
      s23: {
        text: "“Actually,” you say, “I think I dropped something on the way in. Be right back!” You put the box down, grab PLONK, and walk very quickly toward the control panel.\n\n“Hey!” the Baron says. “What are you—”\n\n“PLONK! NOW!”\n\nPLONK leaps forward and jams his mop handle into the control panel. Sparks fly. Lights flash. An alarm starts whooping. Then, all along the golden hallway, with a long satisfying hiss, every tank door slides open at once.\n\nThe Baron's mustache uncurls in horror.",
        next: "s24",
      },
      s24: {
        text: "For a moment, nothing moves. The creatures don't know what's happening. They've been in tanks so long they've forgotten what open looks like.\n\nThen the flame-feathered bird stretches its wings all the way out for the first time. It's enormous. It's beautiful. It lets out a cry like a trumpet and flies straight up to the ceiling.\n\nThat's the signal. The six-legged fuzzy thing bounces out of its tank like a furry pinball. The crystal creature swirls into a sparkling tornado. Something round and purple rolls past you giggling. And Noodle bursts out of the silver box singing at the top of its lungs.\n\n“STAMPEDE!” PLONK cries joyfully. “GLORIOUS STAMPEDE!”",
        next: "s25",
      },
      s25: {
        text: "It's chaos. Golden statues topple. The gift shop gets flattened by the fuzzy thing. The Baron's guards run in circles trying to catch the crystal tornado, which keeps reassembling into the shape of a rude face.\n\nYou run to the docking bay and throw open the Biscuit's cargo doors. “Everybody in! Come on!”\n\nThey come. The fuzzy thing bounces in. The purple roly-poly rolls in. The crystal creature pours in like glitter. The flame bird swoops in last, folding its wings and settling on top of the sock crates. Noodle zooms into your arms.\n\n“COME BACK HERE!” the Baron howls, slipping on a puddle PLONK has carefully mopped in his path.",
        next: "s26",
      },
      s26: {
        text: "The Biscuit blasts away from the Menagerie with the most unusual cargo in the history of Zip-Zap Deliveries. The wobbly left engine wobbles harder than ever, but it holds.\n\nYou spend the next three weeks flying every creature home. The fuzzy thing goes back to its jungle moon. The crystal creature joins its cloud on a cold comet. The flame bird returns to a planet of volcanoes and sings its trumpet song from the highest peak.\n\nLast of all, you bring Noodle to the Big Purple. A mountain-sized star-whale rises out of the storm to meet you. Noodle swims to her, tucks under her fin, and turns around to sing you one last thank-you.",
        next: "end_free",
      },
      end_free: {
        text: "When you finally get back to Kettle Station, you're in big trouble. You never delivered the package. You wrecked a famous Menagerie. The Baron is threatening to sue.\n\nThen the videos come out. Every creature, every tank, every sad face. The Interplanetary Wildlife Society shuts the Glimmerbach Menagerie down forever. The Baron has to pay for every creature's trip home, including your fuel and a brand-new left engine.\n\nAunt Zuri, finally over her sniffles, hugs you so hard you both float into the ceiling. “You didn't do the job,” she says. “You did something better.”\n\nPLONK writes a poem about it. It's forty pages long. It's called: MY CAPTAIN, THE HERO. It's actually pretty good.",
        end: "good",
      },
    },
  },
  {
    id: "pickles-for-mayor",
    title: "Pickles for Mayor",
    author: "Wendell T. Bumble",
    color: "#b91c1c",
    color2: "#fde047",
    emoji: "🐶",
    motif: "stripes",
    blurb: "You only wanted to sign your dog up for the Pet Parade. Now he's running for Mayor of Harbor County, and he might actually win.",
    price: 10,
    start: "m1",
    pages: {
      m1: {
        text: "Your dog Pickles is a basset hound with ears like two floppy pancakes and a nose that has never once minded its own business. He has eaten a sock, a remote control and, on one occasion, half a birthday cake while it was still on fire. He is the best dog in Harbor County, and you will fight anyone who says otherwise.\n\nThis morning you're at County Hall in Downtown to sign him up for the Harbor County Pet Parade. Your little sister Bea, who is seven and bossy, holds the leash. Pickles is sniffing a fern very seriously, as if it owes him money.\n\nThe line at the clerk's window is long. The forms are confusing. You grab the first one you see.",
        next: "m2",
      },
      m2: {
        text: "You fill it out carefully. NAME: Pickles. AGE: 5. OCCUPATION: Good Boy. REASON FOR ENTERING: He is very handsome and he deserves it.\n\nYou slide it under the window to the clerk, Mrs. Doris Pennywhistle, who has worked at County Hall for forty-one years and has never once smiled on a weekday.\n\nShe reads the form. She reads it again. She lowers her glasses.\n\n“This,” Mrs. Pennywhistle says, “is the form to run for Mayor of Harbor County.”\n\nYou feel your whole face go hot. “Oh! Sorry! Can I just—”\n\n“Stamped,” says Mrs. Pennywhistle, and BAM, she stamps it. “Accepted. Rules are rules.”",
        next: "m3",
      },
      m3: {
        text: "“He's a DOG,” you say.\n\nMrs. Pennywhistle pulls out a dusty book: the Harbor County Charter of 1850. She flips to a page and taps it. “A candidate must be a resident of the county, of good character, with four limbs and a heartbeat.” She looks over the counter at Pickles. Pickles wags. “Resident? Yes. Four limbs? Yes. Heartbeat? I assume so. Character?”\n\nPickles licks her shoe.\n\n“Excellent,” says Mrs. Pennywhistle. And, for the first time in forty-one years, on a Tuesday, she very nearly smiles.\n\nBy dinnertime, the local news has the story. By bedtime, the whole country does.",
        next: "m3b",
      },
      m3b: {
        text: "The next morning there are nine news vans outside your house. A reporter asks Pickles about taxes. Pickles sneezes on her microphone. It's on every channel by lunch.\n\nThat's when you find out who Pickles is running against. Councilman Gordon Smugly: shiny shoes, shiny suit, shiny forehead. He has a big plan for Harbor County, and he announces it on TV with a giant poster.\n\nSMUGLY SHORES PARKING PARADISE! He wants to pave over Harbor Beach and turn it into the largest parking lot on the coast. “Think of all the parking!” Smugly beams. “Nine thousand spaces! Sand is so messy!”\n\nBea's mouth falls open. “He wants to pave the BEACH?”",
        choices: [["Run a real campaign!", "m4"], ["Try to take Pickles off the ballot", "m20"]],
      },
      m20: {
        text: "Back at County Hall, you explain to Mrs. Pennywhistle that this has all been a big mistake. She nods slowly and slides a form across the counter. “Form 88-B. Candidate Withdrawal. It must be signed by the candidate.”\n\n“He's a dog. He can't sign anything.”\n\n“A paw print will do.”\n\nYou press Pickles' paw into the ink pad. You hold the form under him. Pickles looks at the form. He sniffs it thoughtfully. Then he eats it. The whole thing. In two bites. He burps, and a tiny piece of paper floats out.\n\nMrs. Pennywhistle stamps the burped piece. “Withdrawal rejected. Candidate has eaten the paperwork. Rules are rules.”",
        next: "m21",
      },
      m21: {
        text: "On the bus home, Bea crosses her arms. “I think it's a sign,” she says. “Pickles WANTS to be mayor. Also, if he wins, Smugly can't pave the beach. Also, I want to be campaign manager.”\n\nYou look at Pickles. He's lying on the bus floor with his ears spread out like a pancake rug, snoring. He does not look like he wants to be mayor of anything. He looks like he wants a sandwich.\n\nBut there's a whole news van following the bus. And your grandpa in the North End has a big basement where a basset hound could hide for a very, very long time.",
        choices: [["Fine. We campaign!", "m4"], ["Hide Pickles at Grandpa's", "m22"]],
      },
      m22: {
        text: "You sneak Pickles into Grandpa's basement in the North End wearing a disguise: sunglasses, a hat and a fake mustache. On a basset hound, it looks exactly like a basset hound wearing sunglasses, a hat and a fake mustache. Nobody notices anyway.\n\nGrandpa is delighted to have company. He and Pickles watch game shows together all week. Pickles gets very good at shouting at the wrong answers. Well, howling.\n\nYour neighbor Theo, who is eleven and knows how to make websites, sends you updates in a secret group chat. Meanwhile, the news can't find the mysterious missing candidate. Posters go up all over town: WHERE IS PICKLES? People start wearing basset hound ears in solidarity. His poll numbers go up every day he's missing.",
        next: "m23",
      },
      m23: {
        text: "On the night of the Big Debate, Grandpa turns on the TV. There's Councilman Smugly standing at a podium at Old Town Hall. Next to him is an empty podium labeled PICKLES (DOG).\n\nPickles sees Smugly on the screen. His ears lift. His nose twitches. He sniffs the TV. And then, before anyone can stop him, he bolts out the basement door, across the North End, through the park, past three hot dog carts he ignores (a personal first), and up the steps of Old Town Hall.\n\nOn live TV, a basset hound with a fake mustache leaps onto the stage and plops down behind his podium. The crowd goes wild. You and Bea arrive, panting, a minute later.\n\nThe moderator shrugs. “Well. Since you're here.”",
        next: "m10",
      },
      m4: {
        text: "Campaign headquarters is your garage. Bea is campaign manager. She has a clipboard, a whistle and a level of power that frightens you. Your neighbor Theo, who is eleven and knows how to make websites, is in charge of technology. Pickles is in charge of lying on the cool concrete floor.\n\n“Every campaign needs a slogan,” Bea announces, blowing her whistle for no reason. “Something that makes people say, YES. THAT DOG.”\n\nTheo has made two posters on his laptop. One has a giant photo of Pickles looking soulful. The other has Pickles wearing an astronaut helmet with stars behind him.",
        choices: [["VOTE PICKLES: HE'S A GOOD BOY", "m5"], ["PICKLES: FETCH THE FUTURE", "m6"]],
      },
      m5: {
        text: "VOTE PICKLES: HE'S A GOOD BOY. It's simple. It's honest. It's impossible to argue with.\n\nTheo prints five hundred posters, and you stick them up all over Harbor County: in the windows of East Market, on the lampposts of Downtown, on the fence at the airport. Within a day, people are saying it to each other on the street. At the bakery. On the bus.\n\n“Who are you voting for?”\n\n“Pickles. He's a good boy.”\n\nThe slogan gets printed on T-shirts, mugs and, somehow, a hot-air balloon. Nobody knows who paid for the balloon. Bea says not to ask questions.",
        next: "m7",
      },
      m6: {
        text: "PICKLES: FETCH THE FUTURE. It sounds big. It sounds bold. It makes absolutely no sense, and people love it.\n\nTheo prints five hundred posters of Pickles in the astronaut helmet, and you plaster them all over Harbor County. By Wednesday, kids at school are doing a Fetch the Future dance, which is mostly running in a circle and then lying down. By Thursday, grown-ups are doing it too.\n\nA famous rapper posts a video saying “Fetch the future, baby!” and it gets forty million views. Nobody knows what fetching the future means. Bea says that's the point. “It's called MYSTERY,” she says, and blows her whistle.",
        next: "m7",
      },
      m7: {
        text: "Now comes the campaign trail. You take Pickles everywhere. He visits the nursing home in Hilltop, where he lies down on every single person's feet, one at a time, and three grandmothers say it's the best day they've had all year.\n\nHe visits the fire station in Old Town and rides on the truck with his ears flapping. He visits a kindergarten and licks forty-two faces. The kindergarteners can't vote, but their parents can, and they are VERY impressed.\n\nTheo runs a poll on his website. Smugly: 52 percent. Pickles: 31 percent. Undecided: 17 percent.\n\n“We need something big,” Bea says, pacing. “Something that shows Pickles is a man of the people. A dog of the people.”",
        next: "m7b",
      },
      m7b: {
        text: "Something big happens at East Market on Saturday. Pickles is shaking paws when he catches a smell. His nose shoots up. His ears go stiff. He takes off like a furry rocket.\n\nHe charges straight through the crowd, past the hot sauce lady, under a table of melons and right into the sausage stand, where a pickpocket is in the middle of lifting a wallet out of an old man's back pocket. The pickpocket happens to have three sausages in his other hand.\n\nPickles tackles him. Pickles eats the sausages. The police arrive. The old man gets his wallet back.\n\nThe headline the next day says: CANDIDATE CATCHES CROOK. The polls say: Smugly 46. Pickles 44.",
        next: "m8",
      },
      m8: {
        text: "Councilman Smugly is not happy. On Monday, his new TV ad comes out. Spooky music plays over a slow-motion video of Pickles.\n\n“Pickles,” says a deep voice. “No experience. No college degree. Has been seen drinking out of toilets. Has been seen chasing his own tail for nineteen minutes. Is this who you want running Harbor County? Vote Smugly. Because sand is messy.”\n\nBea is so angry her face turns the color of a stop sign. “How DARE he. That tail was really hard to catch!”\n\nTheo cracks his knuckles. “I could make an ad about Smugly. A mean one.” He grins. “I've got some footage of him picking his nose at the Fourth of July picnic.”",
        choices: [["Make a mean ad about Smugly", "m9"], ["Keep it positive", "m9b"]],
      },
      m9: {
        text: "Theo's ad is brutal. It has the nose-picking footage, in slow motion, with dramatic music. It has a photo of Smugly with a mustard stain on his tie. The voice-over says, “Gordon Smugly. Smells like boiled cabbage. Probably.”\n\nYou laugh so hard when you watch it that you fall off the couch. Then it airs.\n\nThe next day, the polls say: Smugly 51. Pickles 37. People think the ad was mean. A grandmother at the bakery tells you she's very disappointed in Pickles. Pickles hangs his head. He doesn't even know what he did, but he can tell everyone is upset.\n\n“Oops,” Theo says quietly.",
        next: "m9c",
      },
      m9c: {
        text: "Bea calls an emergency meeting in the garage. She doesn't even blow her whistle. That's how serious it is.\n\n“Okay,” she says. “We messed up. We have two choices. We can go on TV and say sorry.” She makes a face. “Or we go even bigger. Meaner. Theo, do you have anything else?”\n\nTheo opens his laptop slowly. “I have a video of Smugly trying to parallel park for forty-five minutes. Hitting a mailbox. Twice.”\n\nYou look over at Pickles. He's lying in the corner with his chin on his paws, looking at you with those big, droopy, honest eyes.",
        choices: [["Apologize on live TV", "m9d"], ["Make an even meaner ad", "end_lose"]],
      },
      m9d: {
        text: "You go on the Harbor County Morning Show. The lights are hot. The camera's red light is on. Your knees are shaking.\n\n“Hi. That mean ad was my fault, not Pickles'. He doesn't even know what an ad is. He thinks TV is a box where the squirrels live.” The host laughs. “I'm sorry, Councilman Smugly. You don't smell like cabbage. Probably.”\n\nThen Pickles, who has been sitting quietly next to you, stands up, walks right up to the camera, and licks the lens. The whole screen goes blurry and pink.\n\nThe phone lines at the station light up. Every single caller says the same thing: That was the most honest thing they've ever seen on TV.",
        next: "m10",
      },
      m9b: {
        text: "“No,” you say. “Pickles doesn't do mean. Pickles does good.”\n\nSo instead, your ad shows Pickles at the animal shelter, lying down next to every scared puppy until they stop shaking. It shows him at the beach, digging a hole for a little kid's sandcastle moat. It shows him at the hospital, letting a girl with a cast draw a mustache on him with a washable marker.\n\nAt the end, the screen just says: Pickles. Still a good boy. Even when you're not.\n\nThe next day the polls say: Smugly 47. Pickles 47. Bea blows her whistle so long she gets dizzy and has to sit down.",
        next: "m10",
      },
      m10: {
        text: "Old Town Hall is packed for the Big Debate. People are standing in the aisles. Some are wearing basset hound ears. Smugly stands behind his podium, smoothing his tie. Pickles sits behind his, which is labeled PICKLES (DOG). You stand beside him as his official translator.\n\nThe moderator turns to Smugly first. “Councilman, why should you be mayor?”\n\n“Because I have experience. Because I have a plan. Nine thousand parking spaces!” Applause, a little.\n\nThe moderator turns to Pickles. “Mr. Pickles. What will you do about Harbor Beach?”\n\nEvery single person in the room leans forward. Pickles scratches his ear.",
        choices: [["Let Pickles answer for himself", "m11"], ["Give a speech for him", "m12"]],
      },
      m11: {
        text: "You step back from the microphone. “Pickles can answer for himself.”\n\nPickles stands up. He sniffs the air. He hops off the stage and trots straight over to Councilman Smugly's podium, where a leather briefcase is sitting on the floor. He sniffs it. He grabs the handle in his teeth. He shakes it, hard.\n\nThe briefcase pops open. Out flutter dozens of papers, blueprints, all over the stage. One lands right in front of the TV camera. It says, in big letters: SMUGLY SHORES PHASE TWO: PAVE OLD TOWN PARK. PAVE HILLTOP GARDENS. PAVE EVERYTHING.\n\nThe room goes dead silent. Smugly turns the color of cold oatmeal.",
        next: "m13",
      },
      m12: {
        text: "You lean into the microphone. Your voice wobbles, then gets steady.\n\n“Pickles can't talk. But if he could, I think he'd say this. Harbor Beach is where he learned to swim. It's where he dug his first hole, and his second, and his four-hundredth. It's where kids build sandcastles and grandparents find seashells and everybody watches the sunset together. You can't park a sunset. You can't park a sandcastle.”\n\nPickles throws his head back and lets out the longest, loudest, most heartfelt basset hound howl in history. AROOOOOOOOOOOO.\n\nThe crowd leaps to its feet. Somebody starts chanting. “PICK-LES! PICK-LES!” Smugly yawns into his microphone. Everybody hears it.",
        next: "m13",
      },
      m13: {
        text: "Election Day morning. You wake up early, too nervous to eat. You go to Pickles' bed to give him his lucky ear scratch.\n\nThe bed is empty.\n\nThe back door is open a crack. There are muddy paw prints across the kitchen floor. And on the counter is a half-eaten bagel, which is definitely a clue.\n\n“He's MISSING?” Bea shrieks. “On ELECTION DAY? Doesn't he know how campaigns work?”\n\nTheo checks his phone. “People are posting from all over. Someone thinks they saw a basset hound heading toward the beach. Someone else thinks they saw one heading toward East Market. Near the sausage stand.”",
        choices: [["Search Harbor Beach", "m14"], ["Search East Market", "m16"]],
      },
      m14: {
        text: "You race to Harbor Beach on your bikes. The sun is just coming up. And there, at the edge of the sand, you hear barking. Deep, loud, furious basset hound barking.\n\nThree big yellow bulldozers are rolling toward the beach. Behind them is a truck with SMUGLY SHORES CONSTRUCTION painted on the side. Smugly is so sure he's going to win that he's starting early.\n\nAnd standing right in front of the biggest bulldozer, all four legs planted in the sand, ears flying in the wind, is Pickles. He is not moving. He is barking his head off. The bulldozer driver has stopped and is looking very unsure.",
        next: "m15",
      },
      m15: {
        text: "You whip out your phone and start filming. Theo starts a livestream. Within five minutes, people start showing up. Joggers. Surfers. A man in a bathrobe holding a cup of coffee. Then more. Then hundreds.\n\nThey stand next to Pickles in a long line across the sand, arm in arm. Kids. Grandparents. Mrs. Pennywhistle from County Hall, in a sun hat, with a sign that says RULES ARE RULES, AND THE RULE IS: NO.\n\nThe bulldozer drivers climb down from their machines. One of them pats Pickles on the head. “Sorry, buddy,” he says. “I like this beach too.” They all go home.",
        next: "m15b",
      },
      m15b: {
        text: "That night, the whole town gathers in Old Town Square for the results. A giant screen shows the numbers. You're holding Pickles in your arms. He weighs about as much as a bag of potatoes and he's drooling on your shirt, but you don't care.\n\nMrs. Pennywhistle climbs onto the stage with an envelope. She opens it. She clears her throat. She lowers her glasses.\n\n“With eighty-one percent of the vote,” she says, “the new Mayor of Harbor County is…”\n\nShe pauses for so long that Bea blows her whistle at her.\n\n“PICKLES!”",
        next: "end_best",
      },
      end_best: {
        text: "The square explodes. Confetti. Kazoos. Someone sets off the fireworks a little early. Pickles licks your entire face from chin to forehead.\n\nMayor Pickles' first act is to make Harbor Beach a protected park forever. Officially, Mrs. Pennywhistle signs all the paperwork as Deputy Mayor, since she's the only person who understands it. Unofficially, every decision is made by holding two pieces of paper in front of Pickles and seeing which one he licks.\n\nHarbor County has never been happier. There's a water bowl outside every shop. Tuesdays are now Belly Rub Day. And the Mayor's office has a brand-new beanbag where the big leather chair used to be.\n\nIt's the best four years in the history of Harbor County. Pickles runs again. He wins again.",
        end: "best",
      },
      m16: {
        text: "You race to East Market. It's early, and the stalls are just opening. You check the fish stall, the hot sauce tent and the melon table. No Pickles.\n\nThen you reach the sausage stand. The owner, a big man named Sal, is standing with his hands on his hips, staring at something on the ground. “I turned around for ONE minute,” he says. “ONE.”\n\nLying in a heap of empty sausage strings, with a belly as round as a basketball, is Pickles. He's fast asleep and snoring. He's smiling. He has eaten forty sausages.\n\n“I'll pay for those,” you say weakly.",
        next: "m17",
      },
      m17: {
        text: "You and Bea and Theo carry Pickles to the polling station in a wheelbarrow. He sleeps the entire day. He sleeps through people taking selfies with him. He sleeps through a marching band. He sleeps through Smugly giving a speech about how a responsible candidate does not eat forty sausages on Election Day.\n\nThat night, in Old Town Square, Mrs. Pennywhistle climbs on stage with the results. She opens the envelope. She reads it. She reads it again. For the second time in her life, she looks surprised.\n\n“It's a tie,” she says. “Exactly. Twenty-two thousand, four hundred and six votes each.”",
        next: "end_tie",
      },
      end_tie: {
        text: "Mrs. Pennywhistle checks the Charter of 1850. In a tie, it says, the two candidates shall share the office until one of them gives up.\n\nSo Harbor County gets two mayors. Mayor Smugly gets the big desk. Mayor Pickles gets the floor under it. Every time Smugly unrolls a blueprint for a parking lot, Pickles lies on it. Or chews it. Or, once, does something worse to it, and the janitor has to be called.\n\nAfter three months, Smugly gives up. He resigns and opens a car wash, where he is honestly much happier. Mayor Pickles governs Harbor County alone. His first official act is to name Sal's sausage stand a Historic Landmark.\n\nSal sends him a thank-you sausage every single day.",
        end: "funny",
      },
      end_lose: {
        text: "Theo's second ad shows Smugly hitting the mailbox. Twice. With honking sound effects. Then a third ad with the cabbage joke again, louder.\n\nIt's a disaster. People are tired of all the meanness. On Election Day, Smugly wins with sixty percent of the vote. The plans for the parking lot move forward.\n\nBut here's the thing about Harbor County: it doesn't give up on its beach. Kids start a petition. Grandparents march. Bea organizes a sit-in with her whistle. After six months, Mayor Smugly finally agrees to leave the beach alone, just to make the whistle stop.\n\nPickles never runs for office again. He's much happier as a regular good boy. And you've learned the most important rule of politics: be more like your dog.",
        end: "bad",
      },
    },
  },
  {
    id: "thirteenth-floor",
    title: "The Thirteenth Floor",
    author: "Hazel Grimsby-Oake",
    color: "#3b0764",
    color2: "#a3e635",
    emoji: "🛎️",
    motif: "dots",
    blurb: "The old Gullwing Hotel has twelve floors. Except on stormy nights, at exactly 12:13, when a thirteenth button lights up in the elevator.",
    price: 14,
    start: "g1",
    pages: {
      g1: {
        text: "The Gullwing Hotel is the oldest hotel in Old Town. It has red carpets worn pink in the middle, chandeliers that tinkle when trucks drive by, and a lobby clock so loud you can hear it ticking from the third floor.\n\nYour mom just became the hotel's night manager. On weekends, while she works, you sleep in Room 404, which has a squeaky bed, a painting of a very serious duck, and a radiator that clanks like someone is trapped inside it, politely knocking.\n\nTonight there's a storm. Rain hammers the windows. Thunder rolls over Old Town like bowling balls. And you can't sleep. Not even a little.",
        next: "g1b",
      },
      g1b: {
        text: "At midnight, you give up. Your stomach is growling, and there's a vending machine in the lobby with the good pretzels. Mom said you could get a snack if you were quick and quiet.\n\nThe hallway is dim and long. The wallpaper has a pattern of gulls that seem to be flying very slowly in the corner of your eye. You walk to the old brass elevator. It's the kind with a folding gate you pull shut and a lever instead of buttons that go ding. Above the lever is a panel with twelve round buttons, numbered 1 to 12, worn smooth by a hundred years of fingers.\n\nYou step in, pull the gate closed, and reach for the 1.",
        next: "g2",
      },
      g2: {
        text: "Your watch beeps. 12:13.\n\nThe lights in the elevator flicker. Somewhere far below, the lobby clock strikes once, even though it's not the hour. And on the brass panel, above the 12, a thirteenth button slowly glows into being, like a coin rising up through water. It's green. Softly green. And it's warm, you can feel it from here.\n\nThere is no thirteenth floor at the Gullwing Hotel. You know this. Everybody knows this. The building is twelve stories tall. You've counted the windows from the street.\n\nThe button pulses gently. Like it's waiting.",
        choices: [["Press 13", "g3"], ["Nope. Go back to bed.", "gb1"]],
      },
      gb1: {
        text: "Nope. Absolutely not. You yank open the gate, speed-walk back to Room 404, dive into bed and pull the covers up to your nose. You decide you didn't need pretzels anyway.\n\nThe radiator clanks. Thunder rumbles. You're just starting to calm down when you hear it.\n\nDing.\n\nThe Gullwing's elevator doesn't ding. It's never dinged. But out in the hallway, right outside your door, something goes ding. Then, a minute later, ding again. Ding. Patient. Polite. Like someone who will wait all night if they have to.\n\nUnder your door, a thin line of soft green light glows.",
        choices: [["Okay, FINE. Go to the elevator.", "g3"], ["Hide under the blanket", "gb2"]],
      },
      gb2: {
        text: "You pull the blanket over your head and squeeze your eyes shut. “Go away, please,” you whisper. “I have school on Monday.”\n\nThe dinging stops. You let out a breath.\n\nThen you hear the door open. Footsteps. Lots of footsteps. A trumpet plays a few notes. Somebody whispers, “Is this the place?” and somebody else whispers, “Shh! The guest is sleeping!” and then a third voice says, much too loudly, “WELL, IF THE GUEST WON'T COME TO THE PARTY…”\n\nYou peek out from under the blanket. Your room is full of glowing, see-through people in old-fashioned clothes. And they have brought a band.",
        next: "end_party",
      },
      end_party: {
        text: "It's the ghosts of the Gullwing Hotel, and they have been very lonely for a very long time. There's a jazz band of three ghosts and one ghostly tuba. There's a lady in pearls who keeps trying to tell you about her poodle. There's a bellhop boy in a red cap who keeps apologizing to you for the noise.\n\nBy two in the morning, a ghost named Mr. Fitzwilliam has taught you the Charleston. By three, you're teaching the ghosts the floss. They find it shocking.\n\nAt dawn they fade away, waving. Your mom finds you asleep on the floor, smiling, in a room that has been mysteriously dusted. You're exhausted for two days.\n\nThe bellhop leaves a note on your pillow: Next storm? —I.",
        end: "funny",
      },
      g3: {
        text: "The elevator rises. Past 10. Past 11. Past 12. And then it keeps going, up into a floor that shouldn't exist, with a long, slow creak like an old ship.\n\nIt stops. The gate folds open by itself.\n\nThe hallway in front of you is from another time. Velvet wallpaper the color of plums. Gas lamps flickering in glass shades. Somewhere, faintly, a record player is playing a crackly old song about the moon.\n\nAnd standing right outside the elevator is a boy about your age, in a red bellhop uniform with gold buttons and a little round cap. He's a bit see-through. You can see the wallpaper through his ears.\n\n“Oh, thank goodness,” he says. “You came.”",
        next: "g4",
      },
      g4: {
        text: "“Ignatius Plum,” the boy says, bowing. “Bellhop. You can call me Iggy. Everybody did.” He smiles. He has freckles you can see through. “I've been waiting quite a while.”\n\n“How long?”\n\nHe counts on his fingers. Then gives up. “Since 1926. I had one job. One letter, for Miss Clementine Ashby, Room 1313, from her big brother Arthur, who was away at sea. I dropped it, and it fell behind the radiator, and I've never been able to pick it up again.” He waves his hand through the wall to show you. “Ghost hands. Useless.”\n\nHe looks at you seriously. “But you have living hands. And the floor only stays until one o'clock.”",
        next: "g5",
      },
      g5: {
        text: "“There's just one problem,” Iggy whispers, glancing down the hallway. “Mrs. Grimble.”\n\n“Who's Mrs. Grimble?”\n\n“The head housekeeper. She's been tidying this floor for a hundred years. She is very, very strict about bedtime.” He shivers. “If she catches a guest out of bed after midnight, she tucks them in. Very firmly. And they don't wake up until morning.”\n\nFar down the hallway, you hear a jingle of keys. A smell of lemon polish and lavender drifts toward you.\n\nIggy points to a little brass door in the wall beside you. “That's the laundry chute. It goes down to the old laundry room, and there's a back stairway to 1313 from there. Or we sneak past her down the hallway.”",
        choices: [["Sneak down the hallway", "g6"], ["Take the laundry chute", "g9"]],
      },
      g6: {
        text: "You tiptoe down the plum-colored hallway. The carpet swallows your footsteps. On the walls hang old paintings of hotel guests, and their painted eyes seem to slide sideways to follow you. One of them, a man with a huge white mustache, definitely winks.\n\nAround the corner, you see her.\n\nMrs. Grimble is tall and thin and gray and floats about an inch off the floor. She is dusting a vase with a feather duster, humming. A giant ring of keys hangs from her belt. Over her arm is a fluffy white quilt.\n\nShe stops humming. She sniffs the air. “Hmm,” she says. “I smell… someone… who should be… in BED.” She starts to turn around.",
        choices: [["Make a mess to distract her", "g7"], ["Stay perfectly still", "g8"]],
      },
      g7: {
        text: "Your eyes land on a little table with a glass bowl full of peppermints. You give it the gentlest nudge.\n\nThe bowl tips. Peppermints scatter across the floor, rolling in every direction, clicking under chairs and into corners.\n\nMrs. Grimble gasps like she's been personally insulted. “A MESS! On MY floor!” She swoops toward the peppermints with her feather duster flying, muttering, “Untidy, untidy, untidy,” and starts picking them up one by one, polishing each one before putting it back.\n\nIggy grabs your sleeve. “Now!” You dash past behind her back. She doesn't even look up. She's counting peppermints.",
        next: "g11",
      },
      g8: {
        text: "You freeze. You make yourself as stiff as a statue. Maybe she'll think you're part of the decorations.\n\nMrs. Grimble turns around. She floats down the hallway toward you. Closer. Closer. She stops right in front of you and leans down until her long gray nose is an inch from yours. She smells like lavender and lemon polish and a very, very old cupboard.\n\n“Well, well,” she says softly. “A little guest. Up so late. With such tired eyes.”\n\nShe shakes out the fluffy white quilt. It's the softest thing you have ever seen. Just looking at it makes you yawn.\n\n“Bedtime,” says Mrs. Grimble.",
        next: "g8b",
      },
      g8b: {
        text: "You try to run. But the quilt is already settling around your shoulders, warm and heavy, like being hugged by a cloud. You can smell cocoa and clean sheets and summer rain.\n\nMrs. Grimble guides you, gently and firmly, into a room with a giant four-poster bed. She tucks the quilt in on all sides, very tight, the way they did it in 1926.\n\nFrom the doorway you hear Iggy whisper, “No, no, no! Wake up! Please!”\n\nBut your eyes are so heavy. And the bed is so soft. And Mrs. Grimble is humming a lullaby about the moon, the same song from the record player.\n\n“Goodnight, little guest,” she says, and turns down the gas lamp.",
        next: "end_tucked",
      },
      end_tucked: {
        text: "You wake up in an armchair in the lobby. Sunlight is pouring through the windows. The storm is over. Your mom is shaking your shoulder, laughing. “Did you sleepwalk? You've been snoring down here since one o'clock!”\n\nYou run to the elevator. Twelve buttons. Only twelve. You press your hand against the place where the thirteenth one was. It's cold.\n\nYou check every stormy night for the rest of the year. The button never comes back. Iggy said the floor appears only once in a long, long while.\n\nBut sometimes, late at night, you hear the lobby clock strike once when it shouldn't. And you whisper, “Sorry, Iggy. I'll keep watching.” And you always will.",
        end: "bad",
      },
      g9: {
        text: "You climb into the laundry chute feet first. Iggy floats in beside you, cap held to his head. “Hold on to your knees!”\n\nWHOOOOOSH. You shoot down a twisting brass tube, around and around, faster and faster, like the best water slide in the world but without the water. You scream. Iggy whoops. Then you shoot out the bottom and land in an enormous basket of fluffy white towels.\n\nYou sit up. The old laundry room is huge and steamy and lit by flickering green light. And everywhere, flying through the air like jellyfish, are ghostly white bedsheets, flapping slowly, drifting, folding themselves into perfect squares.",
        next: "g10",
      },
      g10: {
        text: "One of the sheets drifts down and hovers in front of your face. It has no face, but somehow it seems curious. It tilts. You tilt back. It flaps happily.\n\n“They like you,” Iggy says. “They used to be the hotel's sheets. They got so used to being folded, they kept doing it by themselves.”\n\nA ghostly cat with a crooked tail walks along a shelf, swatting lazily at the flying sheets. It looks at you, blinks once, and walks right through a washing machine.\n\nThe sheets flutter together and point, like a soft white arrow, toward a narrow spiral staircase in the corner. A little brass sign at the bottom says: GUEST FLOOR. 1313 THIS WAY.",
        next: "g11",
      },
      g11: {
        text: "The door of Room 1313 is painted dark green with a brass knocker shaped like a gull. Iggy stands back. “You knock. Guests don't open doors for ghosts. It's a rule.”\n\nYou knock. Three times. The sound echoes.\n\nNo answer. Then, slowly, the door swings open by itself.\n\nThe room is frozen in time. A little bed with a quilt covered in sailboats. A doll on the windowsill. A calendar on the wall turned to December 1926, with the 12th circled in red, and in a child's handwriting: MY BIRTHDAY!!! ARTHUR COMING HOME?\n\nIggy stares at the floor. “Clementine was eight,” he says quietly. “She waited all month for that letter.”",
        next: "g11b",
      },
      g11b: {
        text: "You walk to the window. Rain streaks the glass. But the view outside isn't the Old Town you know.\n\nThe streets are lit by gas lamps. There are horses pulling carts, and a few boxy black cars with round headlights, chugging through the puddles. People hurry by in long coats and hats, holding umbrellas. The Old Town clock tower stands in the square, looking brand new, its bronze bell gleaming. Down by the docks, a sailing ship is coming in, lanterns swinging.\n\nYou press your hand to the glass, and it's cold, and real, and a hundred years old.\n\n“Don't stay at the window too long,” Iggy says gently. “It's easy to forget what year you belong to.”",
        next: "g12",
      },
      g12: {
        text: "The radiator is under the window, a big iron monster painted silver. You lie on your stomach and peer behind it. Dust. Cobwebs. A very old peppermint. And there, tucked against the wall, a cream-colored envelope.\n\nYou slide your fingers in and pull it out. It's soft with age, and the stamp has a picture of a ship. It's addressed in big, loopy handwriting: Miss Clementine Ashby, Room 1313, The Gullwing Hotel. On the back: From your brother Arthur, aboard the Sea Lark.\n\nIggy makes a sound halfway between a laugh and a sob. “You got it,” he says. “After a hundred years. You got it.”\n\nThen, far below, the lobby clock begins to chime. 12:45.",
        next: "g13",
      },
      g13: {
        text: "“Fifteen minutes,” Iggy says. “The letter has to leave this floor in living hands before one o'clock, or the floor fades and the letter fades with it. For another hundred years.”\n\nYou hurry to the door. And stop.\n\nMrs. Grimble is floating in the hallway, blocking the way, quilt in her arms. Her eyes go from you, to the open door of 1313, to the dust you just made on the floor by the radiator.\n\n“Out of bed,” she breathes. “And making a MESS.” She floats toward you. The quilt billows like a sail.\n\nBehind you, in the corner of the room, is the brass door of a laundry chute. Down the hallway behind Mrs. Grimble, the elevator waits, its gate open.",
        choices: [["Race for the elevator", "g14"], ["Dive down the laundry chute", "g14b"]],
      },
      g14: {
        text: "You fake left. Mrs. Grimble swoops left. You dodge right and duck under her quilt, and then you're running down the plum-colored hallway as fast as you've ever run, clutching the letter to your chest.\n\nThe painted eyes on the walls follow you. The man with the white mustache cheers. Behind you, keys jangle, closer and closer. “TUCK! TUCK! TUCK!”\n\nYou dive into the elevator and yank the gate shut. The corner of the quilt catches in the gate, flapping. You slam the lever down. The elevator drops.\n\nThe last thing you see is Mrs. Grimble's face through the brass bars, and, strangely, she looks almost proud of you.",
        next: "g15",
      },
      g14b: {
        text: "You sprint across the room, yank open the brass door, and throw yourself into the laundry chute headfirst.\n\nWHOOOOSH! Down and around and down, the letter held tight against your chest. Behind you, you hear Mrs. Grimble's voice echoing down the tube, “Young person! Feet FIRST in the chute! Feet FIRST!”\n\nThe tube twists. The air changes. The green light turns to ordinary yellow, and the smell of lavender turns into the smell of regular detergent. You shoot out the bottom and land, flump, in a rolling canvas laundry cart in the Gullwing's basement. The real basement. The modern one, with a fire extinguisher and a sign that says EMPLOYEES ONLY.\n\nThe letter is still in your hands.",
        next: "g15",
      },
      g15: {
        text: "Somewhere above you, the lobby clock strikes one. BONG.\n\nThe air beside you shimmers green, and there is Iggy, fainter than before. He's smiling so wide his cap is tilted. “Living hands,” he says. “Off the floor. Just in time.”\n\nHe gets fainter. You can barely see him now. “Will you finish it for me? Make sure she gets it?”\n\n“I promise,” you say.\n\nThe next morning, you tell your mom everything. She listens with a funny look. Then she types on her phone. “Clementine Ashby,” she reads. “One hundred and eight years old. Lives at Seaview House in the North End.” She looks up at you, eyes wide. “She's still here.”",
        choices: [["Visit Clementine in person", "g16"], ["Mail the letter to her", "g18"]],
      },
      g16: {
        text: "Seaview House is a sunny yellow building with a garden full of tomato plants and a parrot in the lobby that only says “Bingo!”\n\nClementine Ashby is in a wheelchair by the window, wearing a purple cardigan and enormous earrings shaped like starfish. She's tiny. Her eyes are bright and sharp as a bird's.\n\n“Young person,” she says, “they tell me you've come about the Gullwing. I haven't set foot in that hotel since I was eight years old.” She narrows her eyes. “Do they still have that terrible duck painting?”\n\n“Yes,” you say. “It's in my room.”\n\nShe cackles with delight. “Then sit down. You're my favorite person this year.”",
        next: "g16b",
      },
      g16b: {
        text: "You hand her the envelope. Clementine looks at the handwriting, and she goes completely still.\n\n“Arthur,” she whispers.\n\nShe tells you the story while her fingers shake on the paper. In 1926, her big brother Arthur was a sailor. He promised to write in time for her birthday. No letter ever came. When he finally got home, a month late, she was so angry she wouldn't speak to him for a week.\n\n“He swore he'd written,” she says. “I never believed him. Not once. My whole life.” She laughs, a wobbly laugh. “Oh, that old rascal. He told the truth after all.”\n\nShe opens the envelope very, very carefully.",
        next: "g17",
      },
      g17: {
        text: "She reads it out loud. Arthur's letter is full of whales he's seen, a storm that turned the sky green, and a cook on the ship who could juggle eggs. At the end it says: Happy birthday, Clemmie. When I get home, I'm going to teach you to sail. That's a promise. Your favorite brother (and only brother), Arthur.\n\nPressed inside is a tiny drawing of a sailboat with a girl at the wheel.\n\n“He did teach me,” Clementine says. “I sailed for eighty years.” Tears run down her cheeks, but she's smiling.\n\nThen she looks past you, at the window, and her mouth falls open. “Well, I'll be. Iggy Plum. You're a hundred years late, young man.”",
        next: "end_best",
      },
      end_best: {
        text: "You spin around. Outside the window, faint and glowing in the sunshine, Iggy is standing in the tomato garden in his red uniform. He gives Clementine a deep, proud bow. She waves at him like they're both eight years old again. “He used to sneak me peppermints,” she whispers to you.\n\nIggy looks at you and mouths two words: Thank you. Then he tips his cap, turns, and walks away into the sunlight until there's nothing left but a sparkle.\n\nWhen you put your hand in your pocket, there's something there that wasn't before: a little brass bell, the kind they used to have on hotel desks, with I.P. engraved on top.\n\nYou visit Clementine every Saturday after that. She teaches you to sail.",
        end: "best",
      },
      g18: {
        text: "You decide to mail it. It feels right, somehow, for a letter to finish its journey by post, the way it started.\n\nYou find a big padded envelope and write Clementine's address on it in your neatest handwriting. Inside, with Arthur's letter, you add a note of your own: This letter got lost at the Gullwing Hotel in 1926. A bellhop named Iggy Plum tried very hard to deliver it. I hope it was worth the wait.\n\nYou walk to the blue mailbox on the corner of Old Town Square. You hold the envelope over the slot for a long moment.\n\nThen you let it go. It drops inside with a soft, satisfying thump.",
        next: "end_good",
      },
      end_good: {
        text: "That night at the Gullwing, the little silver bell on the front desk rings by itself. Ding. Just once. Happy. Your mom looks at you. You look at her. Neither of you says anything, but you both smile.\n\nThree weeks later, a letter arrives for you at the hotel. The handwriting is shaky and loopy.\n\nDear kind young person. You have no idea what you've done. My brother always said he wrote, and I never believed him. I'm a hundred and eight and I have finally said sorry to him, out loud, in my garden. Please come for tea. Bring the bellhop if you see him. He owes me peppermints. Love, Clementine.\n\nYou go to tea the very next day. You bring peppermints, just in case.",
        end: "good",
      },
    },
  },
];
