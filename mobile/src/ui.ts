// Display settings that change how every screen looks: text size and language. They live here (not in React state) so
// the shared Text component and the t() helper can read them anywhere; the app remounts its screens when they change.

export type UiPrefs = { role: "parent" | "student" | "worker" | "elder" | "other" | null; textSize: "normal" | "large"; simpleMode: boolean; language: "en" | "hi"; onboarded: boolean };
export const DEFAULT_UI: UiPrefs = { role: null, textSize: "normal", simpleMode: false, language: "en", onboarded: true };

let scale = 1;
let lang: UiPrefs["language"] = "en";

export function applyUi(p: Pick<UiPrefs, "textSize" | "language">) {
  scale = p.textSize === "large" ? 1.2 : 1;
  lang = p.language;
}
export const textScale = () => scale;
export const currentLang = () => lang;

/** Translate an English phrase. English is the key, so untranslated text simply shows in English. */
export function t(en: string, vars?: Record<string, string | number>): string {
  let s = lang === "hi" ? HI[en] ?? en : en;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}

const HI: Record<string, string> = {
  // fridge
  "Fridge": "फ्रिज", "Eat it before it goes off": "खराब होने से पहले खा लें", "Add to fridge": "फ्रिज में जोड़ें", "Ate it": "खा लिया",
  "Eat first": "पहले खाएँ", "Next few days": "अगले कुछ दिन", "Fresh": "ताज़ा", "In {n} days": "{n} दिन में", "1 day late": "1 दिन देर", "{n} days late": "{n} दिन देर",
  "Eat these today": "आज इन्हें खाएँ", "Use these tomorrow": "कल तक इस्तेमाल करें",
  "Still good, add 2 days": "अभी ठीक है, 2 दिन बढ़ाएँ", "Threw it away": "फेंक दिया", "Remove from list": "सूची से हटाएँ",
  "Tap everything you bought. We'll remind you before each one goes off.": "जो भी खरीदा है उसे दबाएँ। खराब होने से पहले हम याद दिलाएँगे।",
  "Something else": "कुछ और", "e.g. Dragon fruit": "जैसे: ड्रैगन फ्रूट", "Eat within (days)": "कितने दिन में खाएँ", "Add {n} to fridge": "{n} फ्रिज में जोड़ें",
  "Your fridge list is empty": "आपकी फ्रिज सूची खाली है", "to eat today or tomorrow": "आज या कल खाने हैं", "nothing urgent": "कुछ ज़रूरी नहीं", "eaten": "खाए",
  "{n} thrown away, last 30 days": "पिछले 30 दिन में {n} फेंके", "Dates are a rough guide. Smell and look before you eat.": "तारीख़ें मोटा अंदाज़ा हैं। खाने से पहले देख और सूँघ लें।",
  "After you shop, add the fruit and veg here. We'll remind you in the morning and evening before they spoil.": "खरीदारी के बाद फल-सब्ज़ियाँ यहाँ जोड़ें। खराब होने से पहले सुबह-शाम याद दिलाएँगे।",
  "Banana": "केला", "Apple": "सेब", "Orange": "संतरा", "Grapes": "अंगूर", "Mango": "आम", "Papaya": "पपीता", "Strawberries": "स्ट्रॉबेरी", "Pomegranate": "अनार", "Watermelon": "तरबूज़", "Guava": "अमरूद", "Pear": "नाशपाती", "Kiwi": "कीवी", "Pineapple": "अनानास", "Chikoo": "चीकू", "Lemon": "नींबू", "Spinach": "पालक", "Coriander": "धनिया", "Tomato": "टमाटर", "Cucumber": "खीरा", "Carrot": "गाजर", "Capsicum": "शिमला मिर्च", "Milk": "दूध", "Curd": "दही", "Paneer": "पनीर", "Leftovers": "बचा खाना",
  // chat, water, sleep, body
  "Water": "पानी", "Stay hydrated": "पानी पीते रहें", "of {n} glasses": "{n} गिलास में से", "Goal reached. Well done!": "लक्ष्य पूरा। शाबाश!", "{n} more to go": "{n} और बाकी", "Remove a glass": "एक गिलास हटाएँ", "Add a glass": "एक गिलास जोड़ें", "This week": "इस हफ़्ते", "{n} days in a row": "लगातार {n} दिन", "Daily goal": "रोज़ का लक्ष्य", "Glasses a day": "रोज़ के गिलास", "Fewer": "कम", "Sleep": "नींद", "How you slept": "आप कैसे सोए", "Last night": "कल रात", "Not logged yet": "अभी दर्ज नहीं", "7-day average": "7 दिन का औसत", "Log last night": "कल रात की नींद दर्ज करें", "Less": "कम", "How did you feel?": "आपको कैसा लगा?", "Update": "अपडेट", "Save": "सहेजें", "Only you can see this. Not medical advice.": "इसे सिर्फ़ आप देख सकते हैं। यह चिकित्सा सलाह नहीं है।", "Body and vitals": "शरीर और वाइटल्स", "Your numbers, private to you": "आपके आँकड़े, सिर्फ़ आपके लिए", "Body": "शरीर", "BMI is a rough guide only. It is not a diagnosis.": "BMI सिर्फ़ मोटा अंदाज़ा है, निदान नहीं।", "Add a reading": "रीडिंग जोड़ें", "Save reading": "रीडिंग सहेजें", "Latest readings": "ताज़ा रीडिंग", "No readings yet": "अभी कोई रीडिंग नहीं", "New group": "नया ग्रुप", "Pick people from your circles": "अपने सर्कल से लोग चुनें", "Pick someone from your circles": "अपने सर्कल से किसी को चुनें", "Group name": "ग्रुप का नाम", "Search people": "लोग खोजें", "No one to message yet": "अभी संदेश भेजने के लिए कोई नहीं", "Invite family or friends to a circle first. Then you can chat with them here.": "पहले परिवार या दोस्तों को सर्कल में बुलाएँ, फिर यहाँ बात करें।", "Open circles": "सर्कल खोलें", "Online": "ऑनलाइन", "Tap to chat": "बात करने के लिए दबाएँ", "Create group": "ग्रुप बनाएँ", "Yesterday": "कल", "Voice note": "वॉइस नोट", "My location": "मेरी लोकेशन", "Tap to open in maps": "मैप में खोलने के लिए दबाएँ", "Seen": "देखा गया", "Sent": "भेजा गया", "No number yet": "अभी नंबर नहीं", "React": "प्रतिक्रिया", "Reply": "जवाब दें", "Copy": "कॉपी", "Location access needed": "लोकेशन की अनुमति चाहिए", "Please allow location in Settings to share where you are.": "अपनी जगह भेजने के लिए सेटिंग्स में लोकेशन की अनुमति दें।", "is typing…": "लिख रहे हैं…", "Private chat": "निजी चैट", "You": "आप", "Take a photo": "फ़ोटो खींचें", "Choose a photo": "फ़ोटो चुनें", "Search in chat": "चैट में खोजें", "Members and invite": "सदस्य और निमंत्रण", "Family map": "परिवार का नक्शा", "Call": "कॉल", "Close search": "खोज बंद करें", "No messages match": "कोई संदेश नहीं मिला", "Say hello 👋": "नमस्ते कहें 👋", "Replying to": "जवाब दे रहे हैं", "yourself": "खुद को", "Cancel reply": "जवाब रद्द करें", "Attach": "जोड़ें", "Message": "संदेश", "Send": "भेजें", "Invite family": "परिवार को बुलाएँ", "Search": "खोजें", "See where everyone is and share your location": "देखें सब कहाँ हैं और अपनी लोकेशन भेजें", "Create a family circle or join one with an invite code.": "परिवार का सर्कल बनाएँ या निमंत्रण कोड से जुड़ें।", "Unpin chat": "चैट अनपिन करें", "Pin chat": "चैट पिन करें", "Unmute notifications": "सूचनाएँ चालू करें", "Mute notifications": "सूचनाएँ म्यूट करें", "View all": "सब देखें", "Dismiss": "हटाएँ", "Vitals & records": "वाइटल्स और रिकॉर्ड", "Notifications": "सूचनाएँ", "Your profile": "आपकी प्रोफ़ाइल", "Track": "ट्रैक करें", "Activity": "गतिविधि", "Steps and workouts": "कदम और वर्कआउट", "Weight, BP, pulse": "वज़न, BP, नब्ज़", "See how everyone is doing": "देखें सब कैसे हैं", "Calendar, expenses, study, games and more": "कैलेंडर, खर्च, पढ़ाई, खेल और बहुत कुछ",
  // quick add, tools, shortcuts
  "Quick add": "जल्दी जोड़ें", "Photo": "फ़ोटो", "Expense": "खर्च", "Task": "काम", "Share location": "लोकेशन भेजें",
  "Tools for you": "आपके लिए टूल", "Study Buddy": "स्टडी बडी", "Ask Buddy": "बडी से पूछें", "Mind games": "दिमागी खेल",
  "Add note (optional)": "नोट जोड़ें (वैकल्पिक)", "e.g. had it with less oil": "जैसे: कम तेल में बना था",
  "Today's steps": "आज के कदम", "Share my location": "मेरी लोकेशन भेजें",
  // tabs and greetings
  "Home": "होम", "My Day": "मेरा दिन", "Study": "पढ़ाई", "Care": "देखभाल", "Profile": "प्रोफ़ाइल",
  "Good morning": "सुप्रभात", "Good afternoon": "नमस्कार", "Good evening": "शुभ संध्या",
  // Today card
  "Today": "आज", "Now": "अभी", "Nothing scheduled": "आज कुछ तय नहीं है",
  "Add medicines, classes or connect your calendar to see them here.": "दवाइयाँ, क्लास या अपना कैलेंडर जोड़ें, वे यहाँ दिखेंगे।",
  "Add a task": "काम जोड़ें", "All done": "सब हो गया", "{n} to do": "{n} बाकी", "Add a habit": "आदत जोड़ें", "Brain Gym": "ब्रेन जिम",
  "+{n} more today": "आज {n} और",
  // daily check-in
  "Daily check-in": "रोज़ की हाज़िरी", "Let your family know you're fine": "परिवार को बताएँ कि आप ठीक हैं",
  "I'm OK": "मैं ठीक हूँ", "Done today": "आज हो गया", "Tap I'm OK": "\"मैं ठीक हूँ\" दबाएँ",
  "Your family knows you're fine today.": "आपके परिवार को पता है कि आज आप ठीक हैं।",
  "Tap once a day so your family knows you're fine.": "दिन में एक बार दबाएँ, ताकि परिवार जाने कि आप ठीक हैं।",
  "Check-in time": "हाज़िरी का समय", "Save time": "समय सेव करें", "Turn off": "बंद करें", "Or another time": "या कोई और समय",
  // simple home
  "Call for help": "मदद बुलाएँ", "Family chat": "परिवार से बात", "Medicines": "दवाइयाँ", "Photos": "फ़ोटो", "Family": "परिवार",
  "Hold to send SOS": "SOS भेजने के लिए दबाकर रखें", "Messages": "संदेश",
  // care sections
  "Health and safety": "सेहत और सुरक्षा", "Together": "साथ में", "Money": "पैसे", "Move and play": "खेल-कूद",
  "Health Vault": "सेहत की जानकारी", "Family Doctor": "फ़ैमिली डॉक्टर", "Safety": "सुरक्षा", "Safe walk": "सुरक्षित सफ़र",
  "Emergency card": "इमरजेंसी कार्ड", "Daily I'm OK": "रोज़ \"मैं ठीक हूँ\"", "Calendar": "कैलेंडर", "Meetings": "मीटिंग",
  "Family lists": "परिवार की सूची", "Chores & rewards": "काम और इनाम", "Photo albums": "फ़ोटो एल्बम",
  "Expenses": "खर्च", "Add expense": "खर्च जोड़ें", "Split bills": "बिल बाँटें", "Fitness": "फ़िटनेस", "Badges": "बैज", "Games": "खेल",
  // profile and settings
  "Appearance and language": "दिखावट और भाषा", "Text size, language, simple mode": "अक्षर का आकार, भाषा, आसान मोड",
  "Language": "भाषा", "Text size": "अक्षर का आकार", "Normal": "सामान्य", "Large": "बड़ा",
  "Simple mode": "आसान मोड", "Big buttons for the things you use most": "ज़्यादा काम की चीज़ों के लिए बड़े बटन",
  "I use Kizayu as": "मैं Kizayu का इस्तेमाल करता/करती हूँ", "A parent": "माता-पिता के रूप में", "A student": "विद्यार्थी के रूप में",
  "A grandparent": "दादा-दादी / नाना-नानी के रूप में", "Someone else": "किसी और रूप में",
  // onboarding
  "Welcome to Kizayu": "Kizayu में आपका स्वागत है", "Continue": "आगे बढ़ें", "Get started": "शुरू करें", "Skip": "छोड़ें", "Back": "पीछे",
  "Choose your language": "अपनी भाषा चुनें", "Who is using Kizayu?": "Kizayu कौन इस्तेमाल कर रहा है?",
  "We'll show what matters to you first. You can change this later.": "जो आपके काम का है, वह पहले दिखेगा। इसे बाद में बदल सकते हैं।",
  "Make it easy to read": "पढ़ने में आसान बनाएँ", "You're all set": "सब तैयार है",
  "Stay close": "साथ रहें", "Stay safe": "सुरक्षित रहें", "Stay on track": "सही राह पर रहें",
  "Private circles for your family: photos, chat and a shared calendar.": "आपके परिवार के लिए निजी ग्रुप: फ़ोटो, चैट और साझा कैलेंडर।",
  "SOS, location sharing and a daily I'm OK for grandparents.": "SOS, लोकेशन शेयर करना और बड़ों के लिए रोज़ \"मैं ठीक हूँ\"।",
  "Medicines, habits, studies and expenses in one place.": "दवाइयाँ, आदतें, पढ़ाई और खर्च, सब एक जगह।",
  "Daily I'm OK check-in": "रोज़ \"मैं ठीक हूँ\" हाज़िरी",
  "Tap one button each day. If you forget, your family gets a message.": "रोज़ एक बटन दबाएँ। भूल जाएँ तो परिवार को संदेश जाएगा।",
  "Set it up later": "बाद में सेट करें",
  "Theme": "थीम", "Same as my phone": "फ़ोन के जैसा", "Light": "हल्का", "Dark": "गहरा", "The app restarts for a moment to switch colours.": "रंग बदलने के लिए ऐप एक पल के लिए फिर से शुरू होगा।",
  "Are you OK?": "क्या आप ठीक हैं?", "Get help now": "अभी मदद बुलाएँ",
  "It looks like you may have fallen. If you don't answer, your family is alerted in {n} seconds.": "लगता है आप गिर गए हैं। जवाब नहीं दिया तो {n} सेकंड में परिवार को सूचना जाएगी।",
  "Fall alert (beta)": "गिरने पर सूचना (बीटा)", "If the phone senses a fall, it asks if you're OK. No answer in 30 seconds alerts your family.": "फ़ोन को गिरने का पता चले तो वह पूछेगा कि आप ठीक हैं या नहीं। 30 सेकंड में जवाब न मिले तो परिवार को सूचना जाएगी।",
  "Works while Kizayu is open on the screen. Dropping the phone can set it off, so just tap I'm OK.": "यह तब काम करता है जब Kizayu स्क्रीन पर खुला हो। फ़ोन गिरने पर भी चालू हो सकता है, तब बस \"मैं ठीक हूँ\" दबाएँ।",
  "Chats": "चैट", "See all": "सभी देखें", "No messages yet": "अभी कोई संदेश नहीं", "Emergency": "इमरजेंसी", "Next": "अगला", "You're all caught up": "सब कुछ निपट गया",
  "Family knows you are safe": "परिवार जानता है कि आप सुरक्षित हैं", "Turn on daily I'm OK": "रोज़ \"मैं ठीक हूँ\" चालू करें",
  "Turn it on so family knows you're safe": "इसे चालू करें ताकि परिवार जाने कि आप सुरक्षित हैं", "Show today's plan": "आज की योजना दिखाएँ", "Hide today's plan": "आज की योजना छिपाएँ",
  "Overdue": "समय निकल गया", "Due today": "आज जमा करना है", "Taken": "ले ली", "Study time": "पढ़ाई का समय", "Happening now": "अभी चल रहा है",
  "Appointment": "अपॉइंटमेंट", "Birthday": "जन्मदिन", "Anniversary": "सालगिरह", "Online meeting": "ऑनलाइन मीटिंग", "Safe walk is on": "सुरक्षित सफ़र चालू है",
  "Tap I'm safe when you arrive": "पहुँचने पर \"मैं सुरक्षित हूँ\" दबाएँ",
};

Object.assign(HI, {
  // roles and onboarding
  "A working professional": "कामकाजी व्यक्ति के रूप में", "Working professional": "कामकाजी व्यक्ति",
  "Tasks, meetings, expenses, quick shortcuts": "काम, मीटिंग, खर्चे और तेज़ शॉर्टकट",
  "Big buttons, medicines, daily I'm OK": "बड़े बटन, दवाइयाँ, रोज़ \"मैं ठीक हूँ\"",
  "Family, safety, kids' chores and money": "परिवार, सुरक्षा, बच्चों के काम और पैसे",
  "Timetable, assignments, Brain Gym": "टाइमटेबल, असाइनमेंट, ब्रेन जिम", "Show me everything": "मुझे सब कुछ दिखाओ", "A family member": "परिवार के सदस्य के रूप में",
  // care
  "Family Care": "पारिवारिक देखभाल", "SOS": "एसओएस", "Location": "लोकेशन", "Doctor": "डॉक्टर",
  // shortcuts
  "Shortcuts": "शॉर्टकट", "Double tap the back of your phone": "फ़ोन के पीछे दो बार टैप करें", "For you": "आपके लिए", "Copy link": "लिंक कॉपी करें", "Copied": "कॉपी हो गया",
  "Share": "शेयर करें", "Try it": "आज़माएँ", "Set it up on your phone": "अपने फ़ोन में सेट करें", "Add an expense": "खर्चा जोड़ें", "Add a test": "टेस्ट जोड़ें",

  "Starts a 5 second countdown you can cancel, then alerts your family": "5 सेकंड की उलटी गिनती शुरू होती है जिसे आप रोक सकते हैं, फिर परिवार को सूचना जाती है",
  "Jot down something to do, with an optional reminder time": "कोई काम लिखें, चाहें तो याद दिलाने का समय भी जोड़ें",
  "Put an exam or test on your timetable in seconds": "परीक्षा या टेस्ट को सेकंडों में अपने टाइमटेबल में जोड़ें",
  "Amount, category and name in two taps": "रकम, श्रेणी और नाम, बस दो टैप में",
  // task and test
  "What needs doing?": "क्या करना है?", "Time (optional)": "समय (ज़रूरी नहीं)", "Save task": "काम सेव करें", "Save and add another": "सेव करें और एक और जोड़ें",
  "We'll remind you daily at this time": "हम रोज़ इसी समय याद दिलाएँगे", "Use a time like 5:00 PM": "5:00 PM जैसा समय लिखें", "Add a time to get a daily reminder": "रोज़ याद दिलाने के लिए समय जोड़ें",
  "Which test?": "कौन सा टेस्ट?", "Subject (optional)": "विषय (ज़रूरी नहीं)", "Date": "तारीख़", "Or type a date": "या तारीख़ लिखें", "Start time": "शुरू होने का समय", "How long?": "कितनी देर?", "Save test": "टेस्ट सेव करें", "Tomorrow": "कल",
  // habits
  "Stay connected. Stay well.": "जुड़े रहें, स्वस्थ रहें।", "You are all good!": "आप बिल्कुल ठीक हैं!", "Stay connected with your loved ones": "अपनों से जुड़े रहें", "Search chats...": "चैट खोजें...",
  "Recent Chats": "हाल की चैट", "View": "देखें", "Hide": "छिपाएँ", "Today's Tasks": "आज के काम", "A productive day starts with small steps!": "छोटे कदमों से एक अच्छा दिन शुरू होता है!",
  "Evening Reminder": "शाम की याद", "Relax and unwind": "आराम करें और सुकून पाएँ", "Add a Habit": "आदत जोड़ें", "Save Habit": "आदत सेव करें", "Icon": "आइकन",
  "Choose from popular habits or create your own": "लोकप्रिय आदतें चुनें या अपनी बनाएँ", "Or add custom habit": "या अपनी आदत जोड़ें",
  "Care Tips": "देखभाल के सुझाव", "For a healthy life": "स्वस्थ जीवन के लिए", "Health": "सेहत", "Emergency": "आपातकाल", "Track & monitor": "ट्रैक और निगरानी", "Get help": "मदद पाएँ",
  "Family Members": "परिवार के सदस्य", "Add": "जोड़ें", "{n} due today": "आज {n} बाकी", "All taken": "सब ले ली गईं",
  "These are general tips, not medical advice. If you feel unwell or have a health condition, talk to your doctor. In an emergency, call your local emergency number.": "ये सामान्य सुझाव हैं, चिकित्सकीय सलाह नहीं। तबीयत ठीक न हो या कोई बीमारी हो तो अपने डॉक्टर से बात करें। आपातकाल में अपना स्थानीय आपातकालीन नंबर मिलाएँ।",
  "Tap to change": "बदलने के लिए छुएँ",
  "Chats": "चैट", "Status": "स्टेटस", "Your status": "आपका स्टेटस", "New chat": "नई चैट", "No chats yet": "अभी कोई चैट नहीं", "Create or join a circle": "सर्कल बनाएँ या जुड़ें",
  "Your health": "आपकी सेहत", "Weekly Activity": "साप्ताहिक गतिविधि", "See details": "विवरण देखें", "Hydration": "पानी", "glasses": "गिलास", "Glass": "गिलास", "Goal reached": "लक्ष्य पूरा", "steps": "कदम",
  "Complete your profile": "अपनी प्रोफ़ाइल पूरी करें", "Save profile": "प्रोफ़ाइल सहेजें", "Sex": "लिंग", "Female": "महिला", "Male": "पुरुष", "Other": "अन्य", "Height": "कद", "Weight": "वज़न",
  "Care and safety": "देखभाल और सुरक्षा", "More": "और", "Moments": "पल", "Start a walk or run": "सैर या दौड़ शुरू करें",
  "Keep going, you're doing great": "ऐसे ही चलते रहिए, आप बहुत अच्छा कर रहे हैं",
  "Drink Water": "पानी पिएँ", "Log Activity": "गतिविधि जोड़ें", "Track Medicines": "दवाइयाँ", "Health Insights": "सेहत की झलक", "Goal reached!": "लक्ष्य पूरा!", "Let's get moving": "चलिए चलें", "A slower day": "आज थोड़ा धीमा दिन", "You're on track!": "आप सही राह पर हैं!", "View details": "विवरण देखें", "Take care, you're doing great today": "ख़याल रखिए, आप आज बहुत अच्छा कर रहे हैं", "You walked {n} steps today.": "आज आप {n} कदम चले।", "Track a walk to see how your day compares.": "सैर शुरू करें और देखें आपका दिन कैसा रहा।",
  "Log Food": "खाना जोड़ें", "Scan": "स्कैन", "Food Today": "आज का खाना", "Food today": "आज का खाना", "Log food": "खाना जोड़ें", "Log your first meal": "अपना पहला खाना जोड़ें", "Snap your plate for a rough calorie estimate": "थाली की फ़ोटो लें, मोटा कैलोरी अनुमान पाएँ", "In Health Vault": "हेल्थ वॉल्ट में", "Scan your meal": "खाना स्कैन करें", "Save to Health Vault": "हेल्थ वॉल्ट में सहेजें", "What did you eat?": "आपने क्या खाया?", "Calories (kcal)": "कैलोरी (kcal)", "Protein": "प्रोटीन", "Carbs": "कार्ब्स", "Fat": "वसा", "protein": "प्रोटीन", "estimate": "अनुमान", "Breakfast": "नाश्ता", "Lunch": "दोपहर का खाना", "Dinner": "रात का खाना", "Snack": "नाश्ता (हल्का)", "No meals yet": "अभी कोई खाना नहीं", "Eaten today": "आज खाया",
  "How often": "कितनी बार", "Daily": "रोज़", "Weekly": "हफ़्ते में", "Custom": "अपनी पसंद",
});
