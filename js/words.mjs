// Forehead Word: the pure rules. No DOM. Shared by the page, the online game and the tests.

// The key a guess and a word are compared by: case, spaces, punctuation and accents ignored, a leading
// "a" / "an" / "the" dropped, simple plurals folded to the singular (cats/cat, boxes/box, cherries/cherry,
// glasses/glass). Nothing fuzzier: a near miss is for the other players to judge ("Close enough").
export function wordKey(w) {
  let t = String(w == null ? "" : w).normalize("NFD").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  t = t.replace(/^(a|an|the) (?=\S)/, "");
  let k = t.replace(/ /g, "");
  if (k.length > 4 && k.endsWith("ies")) k = k.slice(0, -3) + "y";
  else if (k.length > 4 && /(ss|sh|ch|x|z)es$/.test(k)) k = k.slice(0, -2);
  else if (k.length > 3 && k.endsWith("s") && !k.endsWith("ss")) k = k.slice(0, -1);
  return k;
}
export const sameWord = (a, b) => { const x = wordKey(a); return !!x && x === wordKey(b); };

// What a player typed, tidied for showing: one line, single spaces, at most 30 characters.
export const MAX_LEN = 30;
export function cleanWord(w) { return String(w == null ? "" : w).replace(/\s+/g, " ").trim().slice(0, MAX_LEN).trim(); }
export const MAX_Q = 80;
export function cleanQuestion(q) { return String(q == null ? "" : q).replace(/\s+/g, " ").trim().slice(0, MAX_Q); }

// Word lists for "Need ideas?" and "Game picks". Family friendly, generic (no brand or film names).
export const CATEGORIES = [
  { id: "animals", name: "Animals", words: ["Dog", "Cat", "Horse", "Cow", "Pig", "Sheep", "Goat", "Chicken", "Duck", "Rabbit", "Mouse", "Lion", "Tiger", "Elephant", "Giraffe", "Zebra", "Monkey", "Gorilla", "Bear", "Panda", "Kangaroo", "Koala", "Wolf", "Fox", "Deer", "Moose", "Camel", "Hippo", "Rhino", "Crocodile", "Snake", "Turtle", "Frog", "Lizard", "Shark", "Whale", "Dolphin", "Octopus", "Jellyfish", "Crab", "Lobster", "Penguin", "Owl", "Eagle", "Parrot", "Flamingo", "Peacock", "Bat", "Squirrel", "Hedgehog", "Skunk", "Raccoon", "Beaver", "Otter", "Seal", "Butterfly", "Bee", "Spider", "Ant", "Snail", "Ladybug", "Sloth", "Llama", "Polar bear", "Cheetah"] },
  { id: "food", name: "Food", words: ["Pizza", "Hamburger", "Hot dog", "Taco", "Burrito", "Spaghetti", "Lasagna", "Sushi", "Pancake", "Waffle", "Bacon", "Egg", "Toast", "Cereal", "Banana", "Apple", "Orange", "Strawberry", "Watermelon", "Pineapple", "Grapes", "Cherry", "Lemon", "Avocado", "Carrot", "Broccoli", "Potato", "Corn", "Tomato", "Onion", "Cucumber", "Mushroom", "Popcorn", "Pretzel", "Cookie", "Cupcake", "Brownie", "Donut", "Ice cream", "Chocolate", "Cheese", "Sandwich", "Soup", "Salad", "French fries", "Chicken nugget", "Peanut butter", "Jelly", "Honey", "Bagel", "Muffin", "Pie", "Cake", "Milkshake", "Lemonade", "Hot chocolate", "Marshmallow", "Pickle", "Rice", "Noodles", "Meatball", "Steak", "Coconut", "Peach", "Blueberry"] },
  { id: "places", name: "Places", words: ["Eiffel Tower", "Grand Canyon", "Statue of Liberty", "Great Wall of China", "Pyramids", "Mount Everest", "Niagara Falls", "Big Ben", "Golden Gate Bridge", "Taj Mahal", "Colosseum", "Stonehenge", "Leaning Tower of Pisa", "Mount Rushmore", "Sydney Opera House", "Amazon rainforest", "Sahara Desert", "North Pole", "South Pole", "Hawaii", "Las Vegas", "New York", "Paris", "London", "Tokyo", "Rome", "Egypt", "Australia", "Canada", "Mexico", "Yellowstone", "Hollywood", "Times Square", "White House", "Antarctica", "Alaska", "Venice", "Iceland", "Machu Picchu", "Easter Island", "Great Barrier Reef", "Mount Fuji", "Grand Central Station", "Space Needle", "Alcatraz", "Death Valley", "Mississippi River", "Nile River", "Pacific Ocean", "Moon", "Mars", "Library", "Airport", "Zoo", "Beach", "Hospital", "School", "Museum", "Castle", "Volcano", "Desert island", "Farm", "Circus", "Bowling alley", "Ski resort"] },
  { id: "jobs", name: "Jobs", words: ["Doctor", "Nurse", "Teacher", "Firefighter", "Police officer", "Pilot", "Astronaut", "Chef", "Baker", "Farmer", "Dentist", "Vet", "Plumber", "Electrician", "Carpenter", "Mechanic", "Lawyer", "Judge", "Scientist", "Engineer", "Architect", "Artist", "Musician", "Singer", "Dancer", "Actor", "Photographer", "Writer", "Librarian", "Mail carrier", "Bus driver", "Taxi driver", "Lifeguard", "Coach", "Referee", "Waiter", "Barber", "Hairdresser", "Cashier", "Banker", "Janitor", "Gardener", "Fisherman", "Soldier", "Sailor", "Zookeeper", "Magician", "Clown", "Detective", "Spy", "News reporter", "Weather forecaster", "Programmer", "Pharmacist", "Surgeon", "Construction worker", "Truck driver", "Flight attendant", "Tour guide", "Painter", "Florist", "Butcher", "Tailor", "Principal", "Coal miner"] },
  { id: "home", name: "At home", words: ["Couch", "Bed", "Pillow", "Blanket", "Lamp", "Table", "Chair", "Television", "Remote control", "Fridge", "Oven", "Microwave", "Toaster", "Blender", "Sink", "Bathtub", "Shower", "Toilet", "Toothbrush", "Toothpaste", "Mirror", "Hairbrush", "Towel", "Soap", "Washing machine", "Dryer", "Vacuum", "Broom", "Mop", "Trash can", "Door", "Window", "Curtain", "Rug", "Clock", "Alarm clock", "Bookshelf", "Picture frame", "Plant", "Candle", "Fan", "Heater", "Light switch", "Stairs", "Closet", "Hanger", "Spoon", "Fork", "Knife", "Plate", "Bowl", "Cup", "Frying pan", "Kettle", "Dishwasher", "Laptop", "Phone charger", "Doorbell", "Mailbox", "Garage", "Ladder", "Umbrella", "Backpack", "Key", "Scissors"] },
  { id: "sports", name: "Sports", words: ["Soccer", "Basketball", "Baseball", "Football", "Tennis", "Golf", "Hockey", "Volleyball", "Swimming", "Running", "Skiing", "Snowboarding", "Surfing", "Skateboarding", "Boxing", "Wrestling", "Karate", "Gymnastics", "Bowling", "Cycling", "Rowing", "Sailing", "Fishing", "Archery", "Fencing", "Badminton", "Table tennis", "Rugby", "Cricket", "Lacrosse", "Ice skating", "Figure skating", "Rock climbing", "Hiking", "Horse riding", "Diving", "Water polo", "Marathon", "Pole vault", "High jump", "Long jump", "Javelin", "Darts", "Pool", "Dodgeball", "Kickball", "Frisbee", "Pickleball", "Curling", "Bobsled", "Triathlon", "Weightlifting", "Yoga", "Kayaking", "Canoeing", "Snorkeling", "Mini golf", "Hula hoop", "Jump rope", "Tug of war", "Hopscotch", "Sumo", "Chess", "Paintball", "Laser tag"] },
  { id: "characters", name: "Characters", words: ["Pirate", "Ninja", "Wizard", "Witch", "Vampire", "Zombie", "Ghost", "Mummy", "Werewolf", "Robot", "Alien", "Superhero", "Princess", "Prince", "King", "Queen", "Knight", "Dragon", "Unicorn", "Mermaid", "Fairy", "Elf", "Giant", "Troll", "Goblin", "Genie", "Cowboy", "Caveman", "Viking", "Samurai", "Mad scientist", "Snowman", "Scarecrow", "Gingerbread man", "Tooth fairy", "Leprechaun", "Santa Claus", "Easter bunny", "Cupid", "Grim reaper", "Monster", "Sea monster", "Bigfoot", "Phoenix", "Centaur", "Cyclops", "Sphinx", "Pharaoh", "Jester", "Sheriff", "Outlaw", "Explorer", "Time traveler", "Secret agent", "Villain", "Sidekick", "Babysitter", "Lumberjack", "Ballerina", "Rock star", "Cheerleader", "Mime", "Ringmaster", "Teddy bear", "Toy soldier"] },
];
export const CAT_IDS = CATEGORIES.map((c) => c.id);
export function wordsIn(cat) {
  const c = CATEGORIES.find((x) => x.id === cat);
  return c ? c.words.slice() : CATEGORIES.flatMap((x) => x.words);   // anything else = every category
}

// n different words from a category (or all), none matching a word in `avoid`. rng = () => [0, 1).
export function pickWords(cat, n, rng, avoid) {
  const pool = wordsIn(cat), out = [], keys = new Set((avoid || []).map(wordKey));
  while (out.length < n && pool.length) {
    const w = pool.splice(Math.floor(rng() * pool.length), 1)[0], k = wordKey(w);
    if (!keys.has(k)) { keys.add(k); out.push(w); }
  }
  return out;
}

// Ordinal for a finishing place: 1st, 2nd, 3rd, 4th ...
export const ord = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th");
