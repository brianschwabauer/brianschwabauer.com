/**
 * Search for the Treasure (2008): a branching film on DVD, where every scene
 * ended on a menu and the remote picked what happened next. The branches are
 * read off the disc itself (its menu and title tables), and the words are the
 * menus' own.
 */
export type Scene = {
	/** What the menu after the scene asked, with the scene each answer plays. */
	choices?: [label: string, scene: number][];
	/** The scene was an ending. */
	end?: { result: 'die' | 'win'; text: string };
};

export const INTRO = 58;
export const FIRST_SCENE = 32;

const HOUSE = 22;
const PARK = 13;
const die = (text: string): Scene => ({ end: { result: 'die', text } });
const win = (text: string): Scene => ({ end: { result: 'win', text } });

/** By the DVD's title number, which is also the video's file name. */
export const SCENES: Record<number, Scene> = {
	1: {
		choices: [
			['Search in bush for basketball', 2],
			['Search on the ground', 3],
		],
	},
	2: {
		choices: [
			['Go in your house to search for the treasure', HOUSE],
			['Go to the park to search for the treasure', PARK],
		],
	},
	3: {
		choices: [
			['Get a band-aid for you knee', 5],
			["Don't get a band-aid for you knee", 4],
		],
	},
	4: {
		choices: [
			['Go to the house', HOUSE],
			['Go to the park', PARK],
		],
	},
	5: die('You get lead poisoning from the band-aid and you die'),
	6: {
		choices: [
			['Check out the glimpse', 7],
			["Don't check it out", 12],
		],
	},
	7: {
		choices: [
			['Drink the liquid', 8],
			["Don't drink it", 9],
		],
	},
	8: die('You drink the liquid which makes you have a seizer.'),
	9: {
		choices: [
			['Toss the liquid on the ground', 11],
			['Set the liquid down gently', 10],
		],
	},
	10: {
		choices: [
			['Go to the house', HOUSE],
			['Go to the park', PARK],
		],
	},
	11: die('You slip on the liquid and you die on impact'),
	12: {
		choices: [
			['Go to the house', HOUSE],
			['Go to the park', PARK],
		],
	},
	13: {
		choices: [
			['Take a break and swing', 14],
			['Keep looking for the treasure', 16],
		],
	},
	14: {
		choices: [
			['Continue looking with hurt leg', 15],
			['Stop looking for the treasure', 18],
		],
	},
	15: die('Your leg makes you bleed internally until you die'),
	16: {
		choices: [
			['Wait six hours more', 17],
			['Leave now for your house', HOUSE],
		],
	},
	17: die("You die of depression because you can't find the treasure"),
	18: {
		choices: [
			['Look for your basketball', 19],
			['Go home', HOUSE],
		],
	},
	19: {
		choices: [
			['Climb a tree on the way home', 57],
			["Don't climb a tree on the way home", 21],
		],
	},
	21: die('You trip on a stick and die'),
	22: {
		choices: [
			['Go upstairs', 49],
			['Go downstairs', 23],
		],
	},
	23: {
		choices: [
			['Check it out', 24],
			['Continue to search for the treasure', 33],
		],
	},
	24: {
		choices: [
			['Get a drink from the fridge', 25],
			["Don't get a drink from the fridge", 26],
		],
	},
	25: {
		choices: [
			['Check under the couch', 41],
			["Don't check under the couch", 42],
		],
	},
	26: {
		choices: [
			['Take a nap', 28],
			["Don't take a nap", 27],
		],
	},
	27: die('You trip on the ground and have a seizer'),
	28: {
		choices: [
			["Don't read the note", 30],
			['Read the note', 29],
		],
	},
	29: {
		choices: [
			['Go to the bathroom', 43],
			['Ignore what the note says', 44],
		],
	},
	30: die('You die of dehydration'),
	31: die('A stranger comes from behind and kills you.'),
	32: {
		choices: [
			['Go straight across the street', 1],
			['Walk on the cross-walk', 6],
		],
	},
	33: {
		choices: [
			['You think that someone is behind you, so grab a weapon', 34],
			["Ignore what you think, don't grab a weapon", 31],
		],
	},
	34: {
		choices: [
			['Let him help you find the treasure', 35],
			["Don't let him join you", 36],
		],
	},
	35: die('The stranger comes from behind and kills you'),
	36: {
		choices: [
			['Die by hand', 37],
			['Die by weapon', 38],
		],
	},
	37: die('The stranger kills you'),
	38: {
		choices: [
			['Run away to the bathroom', 39],
			['Run away to the storage room', 40],
		],
	},
	39: die("You can't open the door and the stranger kills you"),
	40: win('You find the treasure in the storage room'),
	41: die('You get killed by a random stranger'),
	42: win('You find the treasure on the ground'),
	43: die('You trip on the ground and die on impact'),
	44: {
		choices: [
			['Try one last try to find the treasure', 46],
			['Give up forever', 45],
		],
	},
	45: die('You die of depression'),
	46: {
		choices: [
			['Throw away the treasure box', 48],
			['Look in the treasure box', 47],
		],
	},
	47: win('You find the treasure on the ground'),
	48: die('You get a seizer and die'),
	49: {
		choices: [
			['Check it out', 50],
			['Continue searching for the treasure', 53],
		],
	},
	50: {
		choices: [
			['Look at yourself in the mirror', 53],
			["Don't look at yourself in the mirror", 51],
		],
	},
	51: die('Someone sneaks up from behind and kills you'),
	52: die('You die of going to sleep and getting a seizer'),
	53: {
		choices: [
			['Go to bed for the night', 52],
			['Search in the closet for the treasure', 54],
		],
	},
	54: {
		choices: [
			['Go to the bathroom to search for the treasure', 55],
			['Ignore what the note says', 56],
		],
	},
	55: win('You win by finding the treasure in the bathroom'),
	56: die('You trip and die on impact'),
	57: die('You fall out of the tree and have a seizer.'),
};
