# One-off script: adds plain-English ("explain it simply") fields to offences.json
# without hand-editing the large JSON file directly. Safe to delete after running.
import json

SIMPLE = {
  "assault-basic": {
    "elements": "This means someone touched another person on purpose in a way that person didn't want -- like hitting, pushing, or grabbing them -- or made them think they were about to get hurt, like raising a fist. It still counts even if nobody actually got hurt.",
    "arrest": "Police can usually arrest right away, but for a smaller push or shove they might just write down the person's information and have them come to court later instead.",
    "search": "Police can't just search someone's house for this. They usually need a judge's permission (a warrant), unless it's an emergency or the person is already under arrest.",
    "seizure": "If something was used to hurt someone, police can take it and keep it safe as evidence."
  },
  "assault-bh-weapon": {
    "elements": "This is like regular assault, but either a weapon (or something used like one) was involved, or the person actually got hurt -- like a cut, bruise, or something worse than a tiny scrape.",
    "arrest": "Because a weapon or an injury is involved, police usually arrest the person instead of just handing them a notice to come to court.",
    "search": "Police can check the person and the area right around them when arresting, but need a warrant to search a house or car.",
    "seizure": "The weapon, and anything with blood or marks on it, can be collected and photographed as evidence."
  },
  "aggravated-assault": {
    "elements": "This is a very serious assault where someone got badly hurt -- like a deep wound, a lasting injury, a scar that changes how they look, or their life was put in danger.",
    "arrest": "This is serious enough that police will almost always arrest the person and bring them to a bail hearing.",
    "search": "Police need a warrant to search a house, unless there's an emergency -- like helping a victim right away or stopping evidence from being destroyed.",
    "seizure": "Any weapon and evidence like blood or torn clothing is carefully collected and sent for testing."
  },
  "assault-peace-officer": {
    "elements": "This means someone hit, pushed, or fought against a police officer (or someone helping the officer) who was doing their job -- or tried to stop the officer from doing it.",
    "arrest": "Police will usually arrest the person right away because this happened while officers were trying to keep everyone safe.",
    "search": "Police can search the person when arresting them, but need a warrant to search anything else, like a house.",
    "seizure": "Anything the person used against the officer, like a thrown object, can be taken as evidence."
  },
  "uttering-threats": {
    "elements": "This means someone said or wrote that they were going to hurt or kill a person, damage or destroy something, or hurt an animal. It's still a crime even if they never actually try to do it -- just seriously saying it is enough.",
    "arrest": "Police look at how dangerous the threat sounds and whether the person might act on it before deciding to arrest or just have them come to court later.",
    "search": "If the threat was texted or posted online, police usually need a special court order to get those messages from a phone company or website.",
    "seizure": "A phone or note with the threat on it can be taken if it's out in the open; otherwise police need a warrant to look through someone's phone."
  },
  "criminal-harassment": {
    "elements": "This means someone kept doing things that scared another person, over and over -- like following them, showing up at their home or work, or contacting them again and again after being told to stop -- and it made that person truly afraid.",
    "arrest": "Police look at how often it happened and how afraid the person is before deciding whether to arrest right away.",
    "search": "Police usually need a warrant or court order to get text messages, calls, or online messages from a phone company.",
    "seizure": "Notes, gifts, or a phone used to do the harassing can be taken as evidence if lawfully found."
  },
  "break-enter": {
    "elements": "This means someone broke into a place -- like forcing open a door or window -- either planning to commit a crime once inside, or they actually did commit a crime once they got in, like stealing something.",
    "arrest": "If it's someone's home, this is serious and police will almost always arrest. For other buildings, they think carefully about whether an arrest is really needed.",
    "search": "Police need a warrant to search a suspect's house or car for stolen items or tools, unless they see it out in the open or get permission.",
    "seizure": "Tools like pry bars or gloves, and the stolen items themselves, can be taken as evidence."
  },
  "theft-under": {
    "elements": "This means someone took something that wasn't theirs, without permission, planning to keep it or never give it back -- and it's worth $5,000 or less.",
    "arrest": "For smaller thefts, police often just take down the person's information and have them come to court later, instead of arresting them.",
    "search": "Police need a warrant to search someone's home for stolen items, unless it's out in the open or they get permission.",
    "seizure": "If the stolen item is found, it's taken as evidence and later given back to the real owner."
  },
  "theft-over": {
    "elements": "This is the same as regular theft, but the item taken is worth more than $5,000 -- like a car or expensive equipment.",
    "arrest": "Because it's worth more, police usually take this more seriously and are more likely to arrest.",
    "search": "A warrant is needed to search for the stolen item unless it's seen out in the open or the owner/suspect agrees to a search.",
    "seizure": "The stolen item is taken as evidence, along with paperwork showing what it's worth and who owns it."
  },
  "robbery": {
    "elements": "This means someone stole something AND used force or scared someone to make them give it up, or to stop them fighting back -- like grabbing a purse and shoving the owner, or threatening them.",
    "arrest": "This is serious and can be violent, so police almost always arrest rather than just giving a notice to appear later.",
    "search": "Police need a warrant for a house or car search unless there's an emergency, like a weapon still being out there.",
    "seizure": "Any weapon, disguise, or the stolen item can be taken as evidence."
  },
  "mischief": {
    "elements": "This means someone damaged, destroyed, or messed with someone else's property on purpose -- like breaking a window, spray-painting a wall, or ruining something so it stops working.",
    "arrest": "For smaller damage, police often just take down the person's details and let them go, with a court date later.",
    "search": "Police need a warrant to search someone's home for tools or spray cans used, unless they see it out in the open.",
    "seizure": "Tools used to cause the damage, like spray cans, can be taken as evidence."
  },
  "impaired-driving": {
    "elements": "This means someone was driving (or sitting in control of) a vehicle while they had too much alcohol or drugs in their body to drive safely -- or their blood alcohol was at or over the legal limit.",
    "arrest": "Police often arrest the driver right away so they can safely do a breath test and make sure the person doesn't drive again that night.",
    "search": "Police don't need a warrant for a roadside breath test, but they DO need a warrant to search the car for alcohol or drugs beyond that.",
    "seizure": "Open alcohol containers or drugs seen in the car can be taken; the vehicle itself might be impounded under separate rules."
  },
  "dangerous-operation": {
    "elements": "This means someone drove in a way that was truly dangerous to other people -- like extreme speeding or reckless weaving -- not just a small mistake.",
    "arrest": "How serious it is (especially if someone got hurt) affects whether police arrest right away or issue a ticket/notice instead.",
    "search": "A warrant is generally needed to pull data from the car's computer (like its speed at the time of a crash), unless there's an emergency.",
    "seizure": "The vehicle might be impounded, and getting data from its computer usually needs a warrant."
  },
  "possession-stolen-property": {
    "elements": "This means someone had something in their bag, pocket, car, or house that they knew (or really should have known) was stolen by someone else.",
    "arrest": "Police look at whether they know who the person is and whether the stolen item was recovered before deciding to arrest or issue a notice.",
    "search": "A warrant is needed to search a house for stolen items unless police see them out in the open.",
    "seizure": "The item is taken as evidence and checked against its serial number or the real owner's information."
  },
  "fraud": {
    "elements": "This means someone lied or tricked another person (or a company) to take their money, property, or something valuable.",
    "arrest": "Fraud cases usually take longer to look into, so police often have the person come to court rather than arresting right away.",
    "search": "Police almost always need a warrant or court order to get bank records, emails, or other documents.",
    "seizure": "Documents, computers, or phones can be taken as evidence if lawfully in the officer's presence; otherwise a warrant is needed."
  },
  "cdsa-possession": {
    "elements": "This means someone had illegal drugs on them or nearby, and they knew the drugs were there and that they were illegal.",
    "arrest": "For a small personal amount, police often just take the drugs and let the person go with a court date, instead of arresting.",
    "search": "Police need a warrant to search for drugs, unless they see the drugs out in the open, have permission, or it's an emergency.",
    "seizure": "The drugs themselves, and anything used with them, can be taken and sent for testing."
  },
  "cdsa-pp-traffic": {
    "elements": "This means someone had drugs, but it looks like they planned to sell or share them with others -- for example, having a lot more than one person would use, plus scales, baggies, or cash.",
    "arrest": "Because this involves selling drugs, police usually arrest rather than just giving a notice.",
    "search": "A warrant is needed to search a house or car for drugs and selling equipment, unless it's an emergency, out in the open, or permission is given.",
    "seizure": "Drugs, money, scales, baggies, and phones can all be taken as evidence."
  },
  "cdsa-trafficking": {
    "elements": "This means someone actually sold, gave, or delivered illegal drugs to someone else -- or even just offered to.",
    "arrest": "This is serious, so police usually arrest the person rather than letting them go with a notice.",
    "search": "A warrant is needed to search a house or car, unless it's an emergency, out in the open, or permission is given.",
    "seizure": "The drugs, any money used in the deal, and phones or scales can all be taken as evidence."
  },
  "cdsa-production": {
    "elements": "This means someone was making illegal drugs -- like growing plants, running a small lab, or mixing chemicals to create drugs.",
    "arrest": "This is serious and can be dangerous, so police almost always arrest.",
    "search": "A warrant is strongly preferred because drug labs can be dangerous -- specially trained teams often need to plan a safe entry.",
    "seizure": "Equipment, chemicals, and the drugs themselves are taken, usually by specially trained teams because it can be hazardous."
  }
}

SIMPLE_GENERAL = {
  "search": "Police usually need a judge's permission (a warrant) to search someone's home, car, or belongings. There are a few times they don't need one -- like right after arresting someone (checking around them for safety), if someone says it's okay, if there's a true emergency, or if the evidence is just sitting out in plain view.",
  "arrest": "For serious crimes, police can arrest someone right away without asking a judge first. For smaller crimes, police think about whether arresting is really needed, or whether they can just get the person's name and address and have them come to court later instead.",
  "seizure": "When police lawfully take something as evidence, they have to keep careful track of it (like a receipt trail), and eventually either give it back to the owner or ask a court to keep it for good, depending on what it is.",
  "youth": "When the person involved is 12 to 17 years old, there are extra rules to protect them -- like making sure they get a lawyer, telling their parents what's happening, and trying hard not to keep them in custody unless it's really necessary.",
  "privacy": "Police should only collect the personal information they actually need for the investigation, and they can't just share someone's personal information with anyone -- only for specific allowed reasons."
}

path = "offences.json"
with open(path, encoding="utf-8") as f:
    data = json.load(f)

missing = []
for o in data["offences"]:
    s = SIMPLE.get(o["id"])
    if not s:
        missing.append(o["id"])
        continue
    o["simple_elements"] = s["elements"]
    o["simple_arrest"] = s["arrest"]
    o["simple_search"] = s["search"]
    o["simple_seizure"] = s["seizure"]

for key, text in SIMPLE_GENERAL.items():
    if key in data["general"]:
        data["general"][key]["simple"] = text

with open(path, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)

print("Missing simple text for:", missing)
print("Done. Offences updated:", len(data["offences"]) - len(missing))
