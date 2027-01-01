// Pages without a profile: what their keys do, in the page's own words: "R reload", "WSAD/QE — fly", "Press E to use", a list of
// controls on a screen that is hidden now. Only the text is read, nothing is pressed.

export type Act =
  | 'move' | 'fire' | 'aim' | 'jump' | 'use' | 'reload' | 'sprint' | 'crouch' | 'melee' | 'throw' | 'swap' | 'heal' | 'light' | 'map' | 'items'
  | 'gas' | 'brake' | 'handbrake' | 'boost' | 'respawn' | 'horn' | 'car' | 'camera'
  | 'roll' | 'faster' | 'slower' | 'missile' | 'target' | 'shield' | 'gear'
  | 'up' | 'down'
  | 'pause' | 'again' | 'other' | 'none';
/** How a page is moved about in: with the keys that its own words name for that. */
export type Way = 'walk' | 'drive' | 'fly';
export interface Word { code: string; act: Act; /** the page wants it held down for a while */ held?: boolean; /** it stands between two texts, and either could be meant */ unsure?: boolean; /** "press E to …" */ told?: boolean }

function mouse(code: string, names: string[], side: string): Record<string, string> {
  return Object.fromEntries([...names, `${side} click`, `${side}-click`, `${side} mouse`, `${side} mouse button`, `mouse ${side}`].map((n) => [n, code]));
}
const NAMES: Record<string, string> = {
  space: 'Space', spacebar: 'Space', 'space bar': 'Space', пробел: 'Space', shift: 'ShiftLeft', 'left shift': 'ShiftLeft', 'l shift': 'ShiftLeft', ctrl: 'ControlLeft', control: 'ControlLeft', 'left ctrl': 'ControlLeft',
  tab: 'Tab', enter: 'Enter', return: 'Enter', esc: 'Escape', escape: 'Escape', '↑': 'ArrowUp', '↓': 'ArrowDown', '←': 'ArrowLeft', '→': 'ArrowRight', '⇧': 'ShiftLeft',
  ...mouse('Button0', ['lmb', 'click', 'mouse 1', 'mouse1', 'mb1', 'лкм'], 'left'), ...mouse('Button2', ['rmb', 'mouse 2', 'mouse2', 'mb2', 'пкм'], 'right'), ...mouse('Button1', ['mmb', 'mouse 3', 'mouse3', 'mb3', 'скм'], 'middle'),
  wheel: 'Wheel', 'mouse wheel': 'Wheel', 'scroll wheel': 'Wheel', scroll: 'Wheel', mouse: 'Mouse', мышь: 'Mouse',
};
const ARROW_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const LONG = Object.keys(NAMES).filter((n) => n.length > 1).sort((a, b) => b.length - a.length).join('|');
/** The keys that go together are written together, too. */
const TOGETHER = /^(?:[WASD]{4}|[ZQSD]{4}|WS|SW|AD|DA|QE|EQ|QD|ZS|RF|ZX|ZC)$/;
/** A letter with Shift held down: "⇧T", "Shift+T". The letters for moving are not among them: "Shift + W" is to run. */
const SHIFTED = '(?:⇧|shift ?[+] ?)[B-CE-RT-VX-Z](?![\\p{L}\\d\'’])';
const ONE = `(?:${SHIFTED}|(?:${LONG}|[Aa]rrow [Kk]eys|[Aa]rrows|ARROW KEYS|ARROWS|[Сс]трелки|СТРЕЛКИ)(?![\\p{L}\\d])|(?:[WASD]{4}|[ZQSD]{4}|WS|SW|AD|DA|QE|EQ|QD|ZS|RF|ZX|ZC|[A-Z])(?![\\p{L}\\d'’])|[↑↓←→]|⇧(?![\\p{L}\\d/+?-]))`;
const KEY = `(?:\\[\\s*${ONE}\\s*\\]|${ONE})`;
const KEYS = `${KEY}(?:\\s*(?:[/,+&]|\\bor\\b|\\band\\b|\\bили\\b)?\\s*(?:(?:the|tap|hold|press)\\s+)?${KEY})*`;
const flags = (s: string) => s.replace(new RegExp(LONG, 'g'), (n) => [...n].map((c) => (/\p{L}/u.test(c) ? `[${c}${c.toUpperCase()}]` : c)).join('')); // letters alone must be capitals, words need not
const LEAD = '(?:(?![↑↓←→⇧\\p{L}])\\W)*'; // an arrow is a key, too, and the letters of other scripts are no marks of a sentence
const REST = '(?:(?!\\p{L})\\W)*$';
const [KEYS_FIRST, KEYS_LAST, KEYS_ONLY, KEYS_TOLD] = [
  `^${LEAD}(?:(?:press|hold|tap|hit|use|нажми(?:те)?)\\s+(?:the\\s+)?)?(${KEYS})(?:\\s+keys?)?\\s*(?:[—–:=-]+>?|\\bto\\b|\\bfor(?: the| a)?\\b)?\\s+(.+)$`,
  `^(.+?)\\s*(?:[—–:=-]+|\\bwith\\b)\\s*(${KEYS})${REST}`, `^${LEAD}(?:(?:press|hold|tap)\\s+)?(${KEYS})${REST}`,
  `\\b(?:[Pp]ress|[Hh]old|[Tt]ap|[Hh]it|PRESS|HOLD|[Нн]ажми(?:те)?)\\s+(?:the\\s+)?(${KEYS})(?:\\s+key)?\\s+(?:to|TO|for|FOR|чтобы|ЧТОБЫ)\\s+(.+)$`,
].map((s) => new RegExp(flags(s), 'u')) as [RegExp, RegExp, RegExp, RegExp];
const EACH_ONE = new RegExp(flags(ONE), 'u');
/** Goes on after a key that has an element of its own: "[Shift] or the right mouse button to zoom". */
const KEYS_MORE = new RegExp(flags(`^\\s*(?:or|или)\\s+(?:(?:the|a)\\s+)?(${KEYS})(?:\\s+(?:key|button))?(?![\\p{L}\\d])\\s*(.*)$`), 'su');
/** "X could not open the link": that is somebody of this name. No key does anything of the kind. */
const TELLS = /^(?:could|couldn['’]?t|cannot|can['’]t|did|didn['’]t|was|wasn['’]t)(?![\p{L}\w])/iu;
/** "Tap [Space] when the circle is green", "Space during a slide to lunge": that is when to press it, not what it does. */
const WHEN = /^\W*(?:when|whenever|while|during|until|once|if|as|then|когда|пока|во время|если)(?!\p{L})/iu;
/** "111 ms early", "+1": what has just happened, not what a key is called. */
const COUNTS = /^\W*\d+(?:[.,]\d+)?(?:\s|$)/;
/** "K" in a circle and "K.R.A" beside it: somebody in a list of the best, and the letter stands for his picture. */
const INITIALS = /^\W*(?:\p{L}\.){1,4}\p{L}?\W*$/u;
/** Keys that are of no use here, but they take their place in a list. */
const OTHER_KEYS = /^\W*(?:mouse ?\d|mb\d|num(?:pad)? ?[\d+*/-]|f\d{1,2}|alt|del(?:ete)?|insert|caps(?: ?lock)?|backspace|(?:page|pg) ?(?:up|down|dn)|thumb ?\d|\d ?[-–—] ?\d)\W*$/i;
const HELD = /(?:hold|удерж\p{L}*)(?: down)?(?: the)?\s*$/iu;
const EACH = new RegExp(flags(ONE), 'gu');

/** The same in Chinese, which puts no spaces between its words. */
const HAN: Partial<Record<Act, string>> = {
  again: '重新开始|重开|再来', respawn: '重生|复位|重置', none: '静音|音乐|音效|全屏|截图|拍照|退出|关闭|返回|跳过', handbrake: '手刹|漂移', shield: '格挡|防御', reload: '换弹|装弹', throw: '投掷|手雷', melee: '近战|挥砍',
  swap: '切换武器|武器', heal: '治疗|回血', light: '手电|车灯|灯光', map: '地图', items: '背包|物品栏', horn: '喇叭|鸣笛', car: '上车|下车|上下车', camera: '视角|镜头', pause: '暂停|菜单', up: '上升', down: '下降',
  crouch: '下蹲|蹲下|蹲伏|潜行', jump: '跳跃|跳', boost: '加速|氮气', sprint: '奔跑|冲刺|疾跑|跑步', fire: '射击|开火|攻击|发射', aim: '瞄准|缩放', use: '互动|交互|拾取|使用|打开|对话', brake: '刹车|倒车', gas: '油门',
  move: '移动|行走|漫步|走动|走路|前进|驾驶|飞行|转向|转弯|游动',
};
/** Nobody steers with an arrow to these. */
const BACK = /^(?:map|pause|none|items|again|use|other)$/;
const HAN_ANY = /\p{Script=Han}/u;
/** Chinese as the rest is read: a space on both sides of a key, the marks of a sentence as in English, and "you may click, or use" before a key left out. */
const spaced = (text: string) => text.replace(/空格键?/gu, ' Space ').replace(/回车键?/gu, ' Enter ').replace(/方向键/gu, ' arrow keys ').replace(/鼠标左键/gu, ' LMB ').replace(/鼠标右键/gu, ' RMB ')
  .replace(/[，、；。]/gu, ' · ').replace(/：/gu, ' : ').replace(/(?<=\p{Script=Han})(?=[\w[])|(?<=[\w\]])(?=\p{Script=Han})/gu, ' ').replace(/(?:^|(?<=[·•|;]))[^·•|;]*?(?:使用|用|按住|按下|按)\s+(?=[\w[])/gu, ' ').replace(/\s+/g, ' ').trim();

/** What he has to do, on the screen for as long as he plays. */
const LIST = '(?:(?:hide|show|toggle|open|close)(?: ?(?:/|or|and) ?)?){1,2} (?:the |your )?(?:(?:task|quest|to-?do) ?)?(?:lists?|tasks?|quests?|goals?|objectives?)', LISTS = new RegExp(LIST, 'i');
/** The first of these words in what a key is said to do. The order decides only between those that begin at the same place. */
const ACTS: Array<[Act, RegExp]> = ([
  ['other', 'record(?:ing)?|export|(?:(?:switch|change|cycle|toggle|select|next) (?:the )?)?(?:fir(?:e|ing) ?(?:modes?|selector)|select[- ]fire)'], // how the weapon fires is no shot
  ['other', '(?:lower|put away|stow) (?:the |your )?(?:weapons?|guns?)|(?:un)?holster|sheathe?|put away'], // empty hands: no other weapon comes
  ['other', 'light (?:attacks?|blows?|hits?|strikes?|cuts?|slash(?:es)?|swings?|punch(?:es)?|kicks?)'], // no lamp
  ['other', LIST], // it lies over the game until it is put away
  ['again', 're-?start|try again|new (?:run|game|race|route)|start (?:race|over|again|the race)|retry|заново|рестарт'],
  ['respawn', 'respawn|reset|recover|unstuck|back (?:on|to)(?: the)? (?:road|street|track|trail|path|course|run|slope|piste)|flip (?:the )?(?:car|vehicle)|вернуть'],
  ['none', 'mute|volume|music|sound|audio|chat|(?:push|hold|press)[ -]to[ -]talk|score ?board|leaderboard|full ?screen|hide|debug|photo|screenshot|save|quit|exit(?: game| to)|fps|language|skip|close|back(?! for(?!\\p{L}))|cancel|confirm|demo|watch|weather|colou?r|settings|options|звук'],
  ['handbrake', 'hand ?brake|e-?brake|drift|ручник'],
  ['missile', 'missiles?|torpedo(?:es)?|rockets?|bombs?|secondary|special|ракет'],
  ['target', '(?:cycle |next |lock(?: on)? )?targets?|lock(?: on)?|цель'],
  ['shield', '(?:barrier )?shields?|block|parry|flares?|щит'],
  ['roll', 'roll|bank|крен'],
  ['faster', 'throttle up|speed up|thrust up|increase (?:throttle|speed|thrust)'],
  ['slower', 'throttle down|slow(?: down)?|thrust down|decrease (?:throttle|speed|thrust)'],
  ['gear', '(?:landing )?gear|flaps'],
  ['reload', 'reload|recharge|перезаряд\\p{L}*'],
  ['throw', 'grenades?|throw|гранат\\p{L}*'],
  ['melee', 'melee|knife|punch|kick|strike|claw|удар\\p{L}*'],
  ['swap', '(?:next |switch |swap |change |cycle |other )?weapons?|swap|switch gun|оружие'],
  ['heal', 'heal|(?:(?:use|take|apply) (?:the |a )?)?(?:first[ -]?aid(?: kit)?|med ?kit|bandage)|лечи\\p{L}*'],
  ['light', '(?:flash|head) ?lights?|lights?|(?:head ?)?lamp|torch|night.?vision|фонар\\p{L}*|фары'],
  ['map', '(?:world )?(?:map|atlas)|карта'],
  ['items', 'inventory|backpack|bag|craft|build|инвентарь'],
  ['horn', 'horn|honk|гудок'],
  ['car', '(?:enter|exit|get in|leave)(?:[ /]+(?:or |and )?(?:enter|exit|out|leave))?(?: of)?(?: the| a)? ?(?:car|vehicle)|car|vehicle'],
  ['camera', 'look (?:back|behind)|rear ?view|cameras?|cam|(?:change |next |switch )?view|cockpit|камера|вид'],
  ['pause', 'pause|menu|пауза|меню'],
  ['up', '(?:fly |go |move |thrust )?(?:ascend|upwards?)|(?:fly|go|move|thrust|altitude) up|rise|gain altitude|вверх|подн\\p{L}*'],
  ['down', '(?:fly |go |move |thrust )?(?:descend|downwards?)|(?:fly|go|move|thrust|altitude) down|lose altitude|вниз|опус\\p{L}*'],
  ['crouch', 'crouch|duck|slide|sneak|prone|присе\\p{L}*'],
  ['jump', 'jump|hop|ollie|leap|прыж\\p{L}*|прыг\\p{L}*'],
  ['boost', 'boost|turbo|nitro|after ?burner|ускор\\p{L}*'],
  ['sprint', 'sprint|run|dash|бег\\p{L}*'],
  ['fire', 'fire|shoot|attack|guns?|lasers?|огонь|стрел\\p{L}*'],
  ['aim', 'aim|zoom|(?:peri)?scope|binoculars|spyglass|sights?|прицел\\p{L}*'],
  ['use', 'use|interact|pick ?up|open|grab|take|loot|buy|act(?:ion)?|enter|talk|speak|revive|board|действ\\p{L}*|взаимод\\p{L}*|использ\\p{L}*'],
  ['brake', 'brakes?|reverse|тормоз'],
  ['gas', 'accelerate|gas|throttle|thrust|pedal|(?:main |engine )?burn|main engine|газ'],
  ['move', 'move(?:ment)?|walk|drive|steer(?:ing)?|fly|flight|pitch|yaw|turn|climb|dive|swim(?:ming)?|strafe|glide|ход\\p{L}*|движ\\p{L}*|рул\\p{L}*|пол[её]т|лет\\p{L}*'],
] as Array<[Act, string]>).map(([act, words]) => [act, new RegExp(`(?<![\\p{L}])(?:${words})(?![\\p{L}])${HAN[act] ? '|' + HAN[act] : ''}`, 'iu')]);
const FLIES = /飞行|(?<!\p{L})(?:fly|flying|flight|pitch|yaw|roll|nose|(?:steer|turn|bank|control) (?:the |your )?(?:glider|plane|jet|ship|aircraft|spaceship)|пол[её]т|лет\p{L}*)(?!\p{L})/iu;
/** A bird or a glider leans into its turns: it does not roll over. */
const BANKS = /^\W*bank(?:ing)?(?!\p{L})/iu;
const LANDS = /^\W*(?:hover|fly|land|take ?off) ?(?:and|or|\/|&) ?(?:land|hover|take ?off)\W*$/i;
const DRIVES = /驾驶|转弯|(?<!\p{L})(?:drive|driving|steer|accelerate|gas|рул\p{L}*)(?!\p{L})/iu;
const WALKS = /漫步|行走|走动|走路|步行|(?<!\p{L})(?:walk|stroll|wander)(?:ing)?(?!\p{L})/iu;
/** "Radio · pause": the game stands still meanwhile, but that is not what the key is for. */
/** A photo of the page itself is of no use in VR. One that is counted, or has to be ready first, is a part of the game. */
const LOOK_WORD = '(?:look|turn|rotate|orbit|(?:move |turn |rotate )?(?:the )?(?:camera|view))(?![\\p{L}])';
const LOOKS = new RegExp(`^\\W*${LOOK_WORD}`, 'iu');
const DRAG_ALONE = /^\W*(?:(?:click|hold|mouse|left|right|lmb|rmb)[\s&+-]*(?:and\s+)?)*drag(?: (?:the )?mouse)?(?:\s*(?:[/,]|or)\s*(?:wheel|scroll|swipe|touch|arrows|arrow keys))?\W*$/i;
/** "Drag to look around", "drag: camera". Not "drag the card to turn it over". */
const DRAG_LOOKS = new RegExp(`(?<![\\p{L}])drag(?: (?:the )?mouse)?(?: to |\\s*[:=–—-]\\s*)${LOOK_WORD}`, 'iu');
const DRAGS = /drag(?:ging)?(?: (?:the|your) mouse| anywhere| the (?:picture|screen))? (?:to |and )?(?:look(?! (?:for|like))|orbit(?: the (?:view|camera))?|(?:turn|rotate|move|swing) the (?:view|camera))(?!\p{L})/giu;
const FINGERS = /touch|thumb|finger|swipe|mobile|phone|tablet/i;
/** A script has "Drag to look around" for a hint that is not on the page now, and not only for the fingers. */
/** "Drag: strike", "Draw a shape and release": the blows are drawn with the mouse, and a click alone is only one of them. No bow: "draw and release" says nothing of a shape. */
const STRIKES = /^\W*(?:strike|slash|slice|cut|swing|attack|sword|blade)(?!\p{L})/iu;
const DRAWS = /(?<!\p{L})(?:(?:draw|trace) (?:an? |the |your )?(?:[\p{L}-]+ )?(?:shapes?|gestures?|strokes?|strikes?|slash(?:es)?|cuts?|runes?|glyphs?|sigils?|symbols?)|(?:drag|swipe)(?: (?:the )?mouse)?(?: to |\s*[:=–—-]\s*)(?:strike|slash|slice|cut|swing|attack))(?!\p{L})/iu;
export function dragsIn(script: string): boolean {
  for (const { index } of script.matchAll(DRAGS)) if (!FINGERS.test(script.slice(Math.max(0, index - 60), index).split(/[.!?;"'`|\n]/).pop()!)) return true;
  return false;
}
const PHOTO = /\bphotos?\b/i, PLAYS_PHOTO = /\bphotos? (?:ready|\(?\d+)|\b(?:snap|take|shoot) (?:an? |the |your )?(?:\p{L}+ )?photos?\b/iu;
const ALSO_PAUSES = /(?<=\p{L})\s*[·•|]\s*(?:pauses?|пауза)\s*$/iu;
const PAUSES = /pause|пауза/i, MENUS = /(?<!\p{L})(?:pause|menu|пауза|меню)(?!\p{L})/iu, LEAVES = /quit|exit|leave|main menu|title/i;
/** "N KM/H" beside a speed: the gear, not a key. */
export const UNIT = /^\W*(?:km\/?h|kph|kmph|mph|m\/s|kts?|knots|rpm|fps|hp|км\/ч|об\/мин)(?!\p{L})\W*$/iu;
/** "Down / up" beside two keys: one for each, in this order. */
/** "Space up · Q down": no more than that beside one key. */
const BARE_WAY = /^\W*(?:(up|вверх)|down|вниз)\W*$/iu;
const UP = '(?:up|rise|ascend|climb|surface|вверх)', DOWN = '(?:down|sink|descend|dive|вниз)', AND = '\\s*(?:[/·•|,&+]|or|and|или|и)\\s*';
const UP_DOWN = new RegExp(`^\\W*${UP}${AND}${DOWN}\\W*$`, 'iu'), DOWN_UP = new RegExp(`^\\W*${DOWN}${AND}${UP}\\W*$`, 'iu');
/** "Throttle up / down" beside two keys. */
const THROTTLE = new RegExp(`^\\W*(?:throttle|thrust|speed|power)\\W+(?:(up|\\+)|down|[-−–])${AND}(?:up|down|[-+−–])\\W*$`, 'iu'), YAW = /(?<!\p{L})(?:yaw|rudder)(?!\p{L})/iu;
const QUICKER = /^\W*(?:(?:go|move|swim|walk|fly) )?faster\W*$/i;
/** Nothing but "hide" beside a key of the body: the player does it, behind something. What hides the page's texts has a letter, or says so. */
const COVER = /^\W*hide\W*$/i, BODY = /^(?:Space|Control|Shift)/;
/** The head of a column of a table: what stands below is no key, whatever its letter. */
const OTHER_DEVICE = /^\W*(?:controller|gamepad|joystick|xbox|playstation|touch(?: ?screen)?|mobile|phone|геймпад|сенсор)\W*$/iu;
/** "Gamepad: A jump · B roll · X interact": those letters are buttons, and the keys of the same letters do something else. Up to where the keyboard has its turn. */
export const OF_PAD = /^\W*(?:gamepad|controller|joystick|xbox|playstation|геймпад|контроллер|manette|mando|controle)(?!\p{L})[^:.;]{0,20}:\s.*?(?:(?:keyboard|keys|клавиатура)(?!\p{L})[^:.;]{0,20}:\s|$)/iu;
const NEAR = 24; // letters: what stands further on belongs to something else

/** To the other players, where many play: what a person in the world says is behind the key that uses things. */
const CHATS = /^\W*(?:talk|speak)\W*$/i, CHAT_KEY = /^(?:Key[TVY]|Enter|Slash)$/;

const SHOOTS = /^\W*(?:fire|shoot|attack)(?!\p{L})/iu;

export function actOf(text: string): Act {
  let act: Act = 'other', at = NEAR;
  for (const [a, words] of ACTS) { const i = text.search(words); if (i >= 0 && i < at) { at = i; act = a; } }
  return act;
}

/** Nothing but names of keys: "[Shift] or right mouse". */
export function onlyKeys(text: string): boolean { return KEYS_ONLY.test(text) && !OTHER_KEYS.test(text); }

export function codesOf(text: string): string[] {
  return (text.match(EACH) ?? []).flatMap((k) => {
    const name = k.toLowerCase();
    if (/^(?:⇧.|shift ?[+])/.test(name)) return ['Shift:Key' + k.at(-1)];
    if (/^(?:arrow|стрелки)/.test(name)) return ARROW_KEYS;
    if (NAMES[name]) return [NAMES[name]];
    return k.length === 1 || TOGETHER.test(k) ? [...k].map((c) => 'Key' + c) : [];
  });
}

/** A piece of the page: a key, a text, or the end of what belongs together. */
type Piece = { keys: string[]; held?: boolean; /** "or" stands after it */ or?: boolean; /** "E / H": each by itself */ each?: string; /** in a `<kbd>`: a key, and no letter that means something else */ cap?: boolean } | { text: string } | null;
interface Pair { keys: string[]; does: string; /** several keys in a row with one text: nobody knows which of them it is about */ many?: boolean; /** the part of the page that says so */ el?: Element; /** on a button of a menu, where the mouse does the same */ pressed?: boolean; held?: boolean; unsure?: boolean; told?: boolean; /** from the tooltip of a button, which can be read in one way only */ named?: boolean; /** one letter in a `<kbd>`, its text right beside it */ cap?: boolean }
/** Keys and texts that take turns: what a key does stands after it or before it. `sure`: there is only one way to read them. */
interface Turns { after: Pair[]; before: Pair[]; sure: 'after' | 'before' | null; pressed: boolean; el?: Element }

export class KeyWords {
  /** Each key once, in the order in which the page names them. */
  readonly words: Word[] = [];
  private lands = false;
  way: Way | null = null;
  /** The keys for that are the arrows, and no letters are named for it. */
  arrows = false;
  /** Escape is said to be the pause, or a menu. */
  escapes = false;
  /** … and only a menu. */
  menus = false;
  /** What the scripts of the page say of that, where no text does. */
  scripted: { pause?: string; menu?: boolean; uses?: readonly string[]; moves?: boolean; reads?: readonly string[]; arms?: boolean; spare?: ReadonlyArray<{ keys: string; does: string }> } = {};
  /** Neither the page's texts nor its scripts know a key for moving about. */
  get still(): boolean { return this.scripted.moves === false && !this.way && !this.across && !this.words.some((w) => /^(?:Key[WASD]|Arrow.*)$/.test(w.code) && w.act !== 'none'); }
  /** The page tells of somebody who punches, ducks, or jumps and reloads: on foot at times, whatever it says of cars. */
  get alsoOnFoot(): boolean { const has = (act: Act) => this.words.some((w) => w.act === act); return has('melee') || has('crouch') || (has('jump') && has('reload')); }
  /** The page tells of a car, and of nobody outside it: otherwise the word says nothing of just now. */
  get drives(): boolean { return this.way === 'drive' && !this.alsoOnFoot; }
  /** A car whose page says what its keys do, and not only how to steer. */
  get car(): boolean { return this.way === 'drive' && this.words.filter((w) => /^(?:handbrake|boost|gear|horn|respawn|camera|car|gas|brake)$/.test(w.act)).length > 1; }
  private onFoot = false;
  /** Some keys only move, neither drive nor fly. */
  private moves = false;
  /** The page says outright that one walks here, and tells of no car: "move" alone may be anything. */
  get walks(): boolean { return this.onFoot && this.way === 'walk' && !this.words.some((w) => /^(?:gas|brake|handbrake|gear|horn|car)$/.test(w.act)); }
  /** Gas on the key ahead and a brake on the key back, and not a word of somebody on foot: a sled, skis, a boat. How it turns such a page often says without a word for it. */
  get pedals(): boolean {
    const on = (act: Act, codes: RegExp) => this.words.some((w) => w.act === act && codes.test(w.code));
    return on('gas', /^(?:KeyW|ArrowUp)$/) && on('brake', /^(?:KeyS|ArrowDown)$/) && !this.onFoot && !this.alsoOnFoot && !this.words.some((w) => w.act === 'car');
  }
  /** An engine with a key of its own, and the keys for moving only steer: a rocket, a lander. Null where the key ahead is the gas, as in a car. */
  get engine(): string | null {
    if (this.words.some((w) => w.act === 'gas' && /^(?:KeyW|ArrowUp)$/.test(w.code))) return null;
    const code = this.way && this.way !== 'walk' ? this.codeOf('gas') : undefined;
    return code && !/^(?:Button|Wheel|Arrow|Key[WASD]$)/.test(code) ? code : null;
  }
  /** What has turned out to be the pause, whatever the page says. */
  pauseBy: 'escape' | 'key' | null = null;
  /** Nothing has paused the page: it is not to be called a pause then. */
  noPause = false;
  /** … but we can stop it ourselves. */
  held = false;
  /** The key that the page names for it, beside Escape or not. */
  get pauseCode(): string | null { return this.codeOf('pause') ?? this.scripted.pause ?? null; }
  /** The page shows a button for its menu, and Y presses that where no key brings one. */
  menuButton = false;
  /** The page tells of a pause or a menu, or Y has brought one. */
  get pauses(): boolean { return !this.noPause && !!(this.pauseBy || this.menuButton || this.escapes || this.scripted.menu || this.pauseCode); }
  /** What a player gets who wants a pause; null: Escape, as everywhere. */
  get pauseKey(): string | null { return this.pauseBy === 'escape' || (!this.pauseBy && this.escapes) ? null : this.pauseCode; }
  /** The other one of the two: a menu that Escape opens beside a key for the pause, or a pause beside that menu. */
  get besidePause(): { code: string; menu: boolean } | null {
    const pause = this.codeOf('pause') ?? this.scripted.pause;
    if (!pause || this.noPause) return null;
    return !this.pauseKey ? (this.menus ? { code: pause, menu: false } : null) : this.scripted.menu ? { code: 'Escape', menu: true } : null;
  }
  /** Arrows that do something of their own beside the letters for moving: "↑ climb". One alone with no word to it only shows the way, as in a compass: "↑ 48 m". */
  get spareArrows(): Word[] {
    const arrows = this.way && !this.arrows ? this.words.filter((w) => ARROW_KEYS.includes(w.code)) : [];
    return arrows.length === 1 && arrows[0]!.act === 'other' && !/\p{L}{3}|\p{Lo}/u.test(this.labelOf(arrows[0]!.code) ?? '') ? [] : arrows;
  }
  /** The page has the same thing at the left and at the right, with a key for each: flippers, paddles, fists. */
  sides: { name: string; left?: string; right?: string } | null = null;
  /** The key that the page asks for at this moment before anything begins: "Press Enter to start". */
  asks: string | null = null;
  /** That key only ends a film. */
  skips = false;
  /** "A / D adjust the aim", and no word of a way ahead: a cue, a club, a cannon. Nobody walks or drives there. */
  get swings(): boolean { return this.across && !this.way; }
  private across = false;
  /** "Pull/release: shoot": a click alone does nothing there, the mouse is moved with its button held. */
  pulls = false;
  /** Some keys roll it to the side: [left, right]. */
  roll: [string, string] | null = null;

  /** A button of the mouse, and the key that does the same: "[Space] or left click". */
  readonly either: Record<string, string> = {};
  /** Only the scripts have said so far what these do. */
  private readonly unseen = new Set<string>();
  /** What the page calls it, for the player to read: "Seal suit". */
  private readonly labels = new Map<string, string>();
  /** What the page calls forward and back, where that is no plain walk or drive: "[W] Flap", "[S] Brake". */
  readonly ahead: { up?: string; down?: string } = {};
  private photos = false;
  /** The page says that dragging the picture turns the view: "Drag to look", "Drag | Look". A click may do something else there. */
  dragLooks = false;
  /** The page says that its blows are drawn with the mouse: "Drag | Strike". */
  draws = false;
  /** Where it says so, and where it says that a click strikes. */
  private readonly drawn = { drag: new Set<Element>(), strike: new Set<Element>() };
  /** Is one of these on the screen at this moment? A pilot looks around with a drag, and the same page has a duel where each click is a blow. */
  shows(what: 'drag' | 'strike'): boolean { return [...this.drawn[what]].some((el) => el.isConnected && seen(el)); }
  private place(what: 'drag' | 'strike', el: Element | undefined): void {
    const { [what]: all } = this.drawn;
    if (all.size >= 8) for (const old of all) if (!old.isConnected) all.delete(old);
    if (el && all.size < 8) all.add(el);
  }
  /** "Drag" was the last text, and the next one says what it does. */
  private drags = false;
  /** As it is now, for the buttons: what is read later does not change it. */
  copy(): KeyWords {
    const to = Object.assign(new KeyWords(), this) as KeyWords & { words: Word[]; labels: Map<string, string>; either: Record<string, string> };
    return Object.assign(to, { words: this.words.map((w) => ({ ...w })), labels: new Map(this.labels), either: { ...this.either }, sides: this.sides && { ...this.sides } });
  }
  /** Takes over what `now` says otherwise than `before`, and nothing else. */
  follow(before: KeyWords, now: KeyWords): void {
    const other = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
    for (const w of now.words) {
      if (!other(w, before.words.find((b) => b.code === w.code))) continue;
      const at = this.words.findIndex((b) => b.code === w.code);
      this.words.splice(at < 0 ? this.words.length : at, 1, { ...w });
    }
    for (const k of ['way', 'arrows', 'roll', 'sides', 'across', 'pulls', 'draws', 'onFoot', 'moves'] as const) if (other(before[k], now[k])) Object.assign(this, { [k]: now[k] });
    Object.assign(this.either, now.either);
    for (const [code, label] of now.labels) this.labels.set(code, label);
  }
  /** What had a name before keeps it. */
  nameAs(before: KeyWords): void { for (const [code, label] of before.labels) this.labels.set(code, label); }
  labelOf(code: string): string | undefined { return this.labels.get(code); }
  /** "Enter  Select" is about the menu: the ray does that, and on the road the key opens what nobody asked for. */
  ofMenu(code: string): boolean { return code === 'Enter' && this.car && /^(?:select|choose|confirm|ok)$/i.test(this.labels.get(code) ?? ''); }
  /** What the page says beside a key at this moment, where that is not what the key is called: "Shift: Fly" while he is in the air. */
  readonly now = new Map<string, string>();
  /** What the page offers on buttons at this moment, by key. */
  offered: ReadonlyMap<string, string> = new Map();
  /** True: other buttons than before. */
  readOffered(root: ParentNode): boolean {
    const before = [...this.offered].join();
    this.offered = offeredIn(root);
    return [...this.offered].join() !== before;
  }
  /** the parts of the page that have said something about keys, with their last text */
  private readonly spots = new Map<Element, string>();
  /** Keys that do one thing in the air and another on the ground, and which of them the page has shown last: such lines fade away after a few seconds. */
  private readonly twice = new Set<string>();
  private readonly shown = new Map<string, string>();
  /** What is hidden says nothing now, and a lone "P" in it is no key for the words that stand after it on the page. */
  private onlySeen = false;
  /** Looks again only at the places where the page has named keys, and only if they have changed: often. True: `now` is another. */
  readNow(): boolean {
    let moved = false;
    for (const [el, was] of this.spots) {
      if (!el.isConnected) { this.spots.delete(el); moved = true; continue; }
      const text = (el.textContent ?? '') + seen(el);
      if (text !== was) { this.spots.set(el, text); moved = true; }
    }
    if (!moved) return false;
    const before = [...this.now].join();
    this.now.clear();
    const all: Array<{ p: Pair; code: string | undefined; label: string }> = [];
    for (const el of this.spots.keys()) {
      if (!seen(el)) continue;
      const found: Array<Pair | Turns> = [];
      this.onlySeen = true;
      try { this.last(el, found); } finally { this.onlySeen = false; }
      for (const p of inGame(inOrder(found), el)) all.push({ p, code: p.keys.find((k) => !/^(?:Key[WASD]|Arrow.*|Mouse|Escape)$/.test(k)), label: labelFrom(p.does) });
    }
    const listed = severalOf(all.filter(({ p, code }) => code && !p.pressed && (!p.el || seen(p.el))).map(({ code, label }) => [code!, label]));
    for (const { p, code, label } of all) {
      if (code && this.twice.has(code) && !listed.has(code) && !p.pressed && (!p.el || seen(p.el))) this.shown.set(code, label);
      if (code && !WHEN.test(p.does) && !COUNTS.test(label) && !p.pressed && !p.unsure && !p.many && label.length > 2 && this.labels.has(code) && this.labels.get(code) !== label && (!p.el || seen(p.el))) this.now.set(code, label);
    }
    for (const [code, label] of this.shown) if (label && !this.now.has(code) && this.labels.get(code) !== label) this.now.set(code, label);
    return [...this.now].join() !== before;
  }
  /** The same from a list that the page keeps in its scripts. What it shows itself counts for more. */
  readList(list: ReadonlyArray<{ keys: string; does: string }>): boolean {
    const before = JSON.stringify(this);
    const shown = new Set(this.words.map((w) => w.code));
    // `KeyE: 'heavy', KeyL: 'heavy'`, and the page tells the player of E: a second key for the same needs no button of its own.
    const told = new Set(list.filter((r) => codesOf(r.keys).some((k) => LETTER.test(k) && shown.has(k))).map((r) => r.does));
    const again = (r: { keys: string; does: string }) => told.has(r.does) && codesOf(r.keys).every((k) => LETTER.test(k) && !shown.has(k)) && !/^(?:swap|items|move)$/.test(actOf(r.does));
    const blows = list.some((r) => /^heavy$/i.test(r.does)); // beside "heavy" a "light" is a blow, no lamp
    for (const row of list) if (onlyKeys(row.keys) && !again(row)) for (const { keys, does } of eachOf(row.keys, row.does) ?? [row]) this.add({ keys: codesOf(keys).filter((k) => !shown.has(k)), does: blows && /^light$/i.test(does) ? 'light attack' : does }, true);
    for (const w of this.words) if (!shown.has(w.code)) this.unseen.add(w.code);
    // Two keys of their own only to roll, and none to jump: nobody walks here, whatever the word for the turns is.
    if (this.way !== 'drive' && this.roll && !this.codeOf('jump') && list.some((p) => /^\W*roll(?: left\W+(?:and |or )?(?:roll )?right)?\W*$/i.test(p.does) && codesOf(p.keys).join() === this.roll!.join())) this.way = 'fly';
    this.landing();
    return JSON.stringify(this) !== before;
  }

  actOf(code: string): Act | undefined { return this.words.find((w) => w.code === code)?.act; }
  codeOf(act: Act): string | undefined {
    // "G  Gun", "Space  Fire": the gun is something to go to where another key says that it fires.
    if (act === 'fire') { const said = this.words.find((w) => w.act === act && SHOOTS.test(this.labels.get(w.code) ?? '')); if (said) return said.code; }
    return this.wordOf(act);
  }
  /** A target is marked with a key first, and another one fires: a ship or a tank. Its speed is an order, and is on no trigger. */
  get marksFirst(): boolean {
    const fires = this.codeOf('fire');
    return !!fires && !fires.startsWith('Button') && this.way !== 'drive' && this.way !== 'fly' && !this.car && SHOOTS.test(this.labels.get(fires) ?? '')
      && this.words.some((w) => w.act === 'target' && w.code !== fires && !w.code.startsWith('Button')) && !this.words.some((w) => /^(?:gas|brake|handbrake|gear|horn|car|jump|sprint|crouch|reload)$/.test(w.act));
  }
  private wordOf(act: Act): string | undefined { return this.words.find((w) => w.act === act && (!w.code.startsWith('Arrow') || this.spareArrows.includes(w)))?.code; }

  /** The page has said so in a sentence, not only side by side. */
  told(code: string): boolean { return !!this.words.find((w) => w.code === code)?.told; }

  toString(): string { return `${this.way ?? '?'}${this.arrows ? ' (arrows)' : ''}${this.roll ? ', roll ' + this.roll.join('/') : ''}${this.swings ? ', aims to the sides' : ''}: ${this.words.map((w) => w.code + ' ' + w.act).join(', ')}`; }

  /** What the page says now; what it has said before stays. True: there is something new. */
  read(root: Element): boolean {
    const before = JSON.stringify(this), found: Array<Pair | Turns> = [];
    this.drags = false;
    this.last(root, found);
    this.drags = false;
    const pairs = inGame(inOrder(found), root);
    // A key alone with a word that nobody knows is only believed among others that are known.
    if (!this.photos && pairs.some((p) => !p.pressed && PLAYS_PHOTO.test(p.does))) {
      this.photos = true;
      for (const w of this.words) if (w.act === 'none' && PHOTO.test(this.labels.get(w.code) ?? '')) w.act = 'other';
    }
    const go = /^(?:Enter|Space)$/, now = pairs.filter((p) => !p.pressed && p.keys.some((k) => go.test(k)) && (!p.el || seen(p.el)));
    const skip = now.find((p) => SKIPS.test(p.does) && (p.el?.textContent ?? '').length < SKIP_ALONE), first = now.find((p) => p.told && BEGINS.test(p.does)) ?? skip;
    this.asks = first?.keys.find((k) => go.test(k)) ?? null;
    this.skips = !!first && first === skip;
    const known = pairs.filter((p) => !/^(?:other|none)$/.test(actOf(p.does))).length;
    // In a language that is not known here no word vouches for another. A letter in a `<kbd>` is a key all the same, where the text beside it can be about nothing else.
    for (const p of pairs) this.add(p, ((known >= 3 || (!!p.cap && !p.unsure && /\p{L}{3}/u.test(p.does))) && !p.pressed) || !!p.named);
    for (const p of pairs) if (p.keys.includes('Button0') && /^(?:fire|melee)$/.test(actOf(p.does))) this.place('strike', p.el);
    if (this.swings && !this.pulls) this.pulls = PULLS.test(root.textContent ?? '');
    // "Shift: hover and land" in the air, "Shift: sprint" on the ground: only one of the two is shown, and which one changes.
    const { twice } = this, said = new Map<string, string>();
    for (const { keys, does, pressed } of pairs) if (keys.length === 1 && !pressed) { const was = said.get(keys[0]!), label = labelFrom(does); if (was === undefined) said.set(keys[0]!, label); else if (was !== label) twice.add(keys[0]!); }
    const listed = severalOf(pairs.filter((p) => p.el && !p.pressed && p.keys.length === 1 && seen(p.el)).map((p) => [p.keys[0]!, labelFrom(p.does)]));
    for (const { el, keys, pressed, does } of pairs) {
      if (el && !pressed && keys.length === 1 && twice.has(keys[0]!) && !listed.has(keys[0]!) && seen(el)) this.shown.set(keys[0]!, labelFrom(does));
      // The element around it: pages put new elements in the place of the old ones.
      const all = el?.parentElement, spot = all && all !== root && all.childElementCount < 12 && (all.textContent ?? '').length < SPOT ? all : el;
      if (spot && !pressed && does.length < 40 && this.spots.size < 24 && !this.spots.has(spot) && (seen(spot) || twice.has(keys[0]!))) this.spots.set(spot, '');
    }
    this.landing();
    return JSON.stringify(this) !== before;
  }

  /** One key to hover and land, and none to jump: it flies, also when the page calls the turns "steer".
   *  Keys that move and one to jump, and a list for some aircraft as well: a city to walk in, where one can fly too. */
  private landing(): void {
    const jumps = !!this.codeOf('jump');
    if (this.lands && this.way !== 'walk' && !jumps) this.way = 'fly';
    else if (this.way === 'fly' && this.moves && jumps) this.way = 'walk';
  }

  /** Keys that a sentence wants held down for something that has no word here. */
  private readonly long = new Set<string>();

  private add({ keys, does: all, held, unsure, pressed, told, many }: Pair, list: boolean): void {
    if (WHEN.test(all) || TELLS.test(all)) return;
    const side = SIDED.exec(all), code = keys.find((k) => !/^(?:Mouse|Wheel|Escape)/.test(k));
    if (side && code && !pressed) {
      const name = side[2]!.toLowerCase(), at = side[1]!.toLowerCase() as 'left' | 'right';
      if (!this.sides || (this.sides.name !== name && !(this.sides.left && this.sides.right))) this.sides = { name };
      if (this.sides.name === name) this.sides[at] ??= code;
      return;
    }
    const does = many ? all : all.replace(ALSO_PAUSES, ''), bare = keys.length === 1 && !pressed && !/^(?:Key[WASD]$|Arrow|Mouse|Button|Wheel|Escape)/.test(keys[0]!) ? BARE_WAY.exec(does) : null, said = bare ? (bare[1] ? 'up' : 'down') : CHATS.test(does) && keys.some((k) => CHAT_KEY.test(k)) ? 'none' : actOf(does), act = said !== 'none' ? said : keys.length === 1 && BODY.test(keys[0]!) && COVER.test(does) ? 'crouch' : this.photos && PHOTO.test(does) ? 'other' : said;
    if (act === 'other' && (COUNTS.test(all) || INITIALS.test(all))) return;
    if (!pressed && !unsure && LANDS.test(does)) this.lands = true;
    if (pressed && act === 'none') return; // "Close  E" on a button: in play the key does something else
    if (keys.length === 1 && !pressed && !unsure && !many) {
      if (keys[0] === 'KeyW' && act === 'other' && list && !PLAIN.test(does)) this.ahead.up ??= labelFrom(does);
      if (keys[0] === 'KeyS' && !PLAIN.test(does) && act !== 'none') this.ahead.down ??= labelFrom(does);
    }
    const button = keys.find((k) => /^Button[02]$/.test(k)), key = keys.find((k) => !/^(?:Button|Mouse|Wheel|Escape)/.test(k));
    if (keys.length === 2 && button && key && !many && !pressed) this.either[button] ??= key;
    if (keys.includes('Escape') && (act === 'pause' || (MENUS.test(all) && !LEAVES.test(all)))) { this.menus = !PAUSES.test(all) && (this.menus || !this.escapes); this.escapes = true; }
    const pair = keys.length === 2 && !pressed && !/^Key[WASD]{2}$/.test('Key' + keys.map((k) => k.slice(3)).join('')) && !keys.some((k) => /^(?:Arrow|Mouse|Button|Wheel|Escape)/.test(k)), throttle = pair && THROTTLE.exec(does);
    if (throttle) {
      for (const [i, code] of keys.entries()) this.words.some((w) => w.code === code) || this.words.push({ code, act: (i === 0) === !!throttle[1] ? 'faster' : 'slower', held: true });
      return;
    }
    if (pair && !this.roll && YAW.test(does)) { this.roll = [keys[0]!, keys[1]!]; return; }
    // "[↑][↓]  Rise or dive": the second one is no other key for the same.
    if (keys.length === 2 && keys.every((k) => /^Arrow(?:Up|Down)$/.test(k)) && (UP_DOWN.test(does) || DOWN_UP.test(does))) {
      for (const [i, code] of keys.entries()) {
        if (!this.words.some((w) => w.code === code)) this.words.push({ code, act: (i === 0) === UP_DOWN.test(does) ? 'up' : 'down', held: true });
        if (!this.labels.has(code)) this.labels.set(code, labelFrom(does));
      }
      return;
    }
    const letters = keys.filter((k) => /^Key[WASDZ]$/.test(k)), arrows = keys.filter((k) => ARROW_KEYS.includes(k)), rolls = ['KeyQ', 'KeyE'].filter((k) => keys.includes(k));
    if (letters.length + arrows.length >= 2 && /^(?:move|gas|brake|roll|sprint|aim|other)$/.test(act)) {
      if (act === 'aim' && [...letters, ...arrows].every((k) => /^(?:Key[AD]|Arrow(?:Left|Right))$/.test(k))) {
        this.across = true;
        if (!this.way) this.arrows = !letters.length;
        return;
      }
      const way: Way = FLIES.test(does) || BANKS.test(does) ? 'fly' : DRIVES.test(does) ? 'drive' : 'walk';
      if (act === 'move' && way === 'walk') this.moves = true;
      if (act !== 'other' && (!this.way || way === 'fly')) this.way = way;
      if (way === 'walk' && WALKS.test(does)) this.onFoot = true;
      if (act !== 'other') this.arrows = arrows.length > 0 && !letters.length;
      if (act === 'roll' && way === 'fly' && !BANKS.test(does) && letters.length === 2 && !rolls.length) this.roll = ['KeyA', 'KeyD'];
      if (way === 'fly' && rolls.length === 2) this.roll = ['KeyQ', 'KeyE'];
      return;
    }
    if (act === 'roll' && keys.length === 2) { this.roll = rolls.length === 2 ? ['KeyQ', 'KeyE'] : [keys[0]!, keys[1]!]; return; }
    // "Wipers · hide interface  E H"
    if (keys.length === 2 && (UP_DOWN.test(does) || DOWN_UP.test(does)) && !keys.some((k) => /^(?:Key[WASD]|Arrow.*|Mouse|Escape)$/.test(k))) {
      for (const [i, code] of keys.entries()) this.words.some((w) => w.code === code) || this.words.push({ code, act: (i === 0) === UP_DOWN.test(does) ? 'up' : 'down', held: true });
      return;
    }
    // "[F][Space] Lock target, fire": a word for each, in their order. With one key among them that moves the player it is something else.
    const own = many ? does.split(/\s+[·•|]\s+/) : [], each = own.length < 2 && (many || pair) && list && !told ? does.split(/\s*,\s+/) : own;
    if (each.length === keys.length && each.length > 1 && !keys.some((k) => /^Key[WASD]$|^Arrow/.test(k))) { keys.forEach((k, i) => this.add({ keys: [k], does: each[i]!, held, unsure, pressed, told }, list)); return; }
    const what = act === 'move' ? 'other' : act === 'other' && keys.includes('ShiftLeft') && QUICKER.test(does) ? 'sprint' : act; // "Shift to fly" is one more thing to press, no way to move about
    if (what === 'other' && list && keys.length === 1 && /^Button[02]$/.test(keys[0]!) && !pressed && does.split(/[,;(]/)[0]!.length < 19 && !/mouse|start|continue|select|play|resume|lock|click/i.test(does) && !this.labels.has(keys[0]!)) this.labels.set(keys[0]!, labelFrom(does));
    // The wheel zooms a map or a camera, it does not aim; and the right button is on the left trigger, whatever a game does with it.
    if (what === 'aim' && keys.every((k) => k === 'Wheel')) return;
    if (list && !pressed && keys.length === 1 && keys[0] === 'Button2' && /^(?:use|throw|melee|shield)$/.test(what)) { if (!this.labels.has('Button2')) this.labels.set('Button2', labelFrom(does)); return; }
    // "Q: stop the storm" in the list, "Hold Q to stop the storm" in play: what no other word says still tells how it is pressed.
    if (held && what === 'other' && keys.length === 1 && !pressed && !many) {
      this.long.add(keys[0]!);
      const known = this.words.find((w) => w.code === keys[0] && w.act === 'other');
      if (known) known.held = true;
    }
    if ((what === 'other' && (!list || many)) || keys.length > 3) return;
    if (/^(?:up|down)$/.test(what) && keys.length === 2 && /up.*down|ascend.*descend|вверх.*вниз/i.test(does)) { // "Space / C: up / down"
      for (const [i, code] of keys.entries()) this.words.some((w) => w.code === code) || this.words.push({ code, act: i ? 'down' : 'up', held: true });
      return;
    }
    for (const key of keys) {
      const code = key === 'Mouse' && what === 'fire' && keys.length === 1 ? 'Button0' : key; // "mouse look and shoot": with its button
      if (code === 'Mouse' || code === 'Escape' || /^Key[WASD]$/.test(code) || (what === 'other' && /^Button|^Wheel/.test(code))) continue;
      const old = this.words.find((w) => w.code === code), was = this.labels.get(code)?.toLowerCase();
      // "Tab  hide" under the list itself says less than "Hide or show the list" among the keys.
      if (old && was && what === 'none' && LISTS.test(was)) continue;
      if (old?.act === 'none' && LISTS.test(does)) { old.act = what; this.labels.set(code, labelFrom(does)); continue; }
      // "Focus" in the list, "Hold Shift to focus and zoom" while he plays: the same, and its button stays the same.
      if (old && was && (labelFrom(does).toLowerCase() + ' ').startsWith(was + ' ')) { this.unseen.delete(code); if (held) old.held = true; if (told) old.told = true; if (old.act === what && !unsure) delete old.unsure; if (what !== 'other') break; continue; }
      if (old && !pressed && this.unseen.delete(code)) { old.act = what; this.labels.delete(code); }
      if (!pressed && (!old || (old.act === 'other' && what !== 'other') || !this.labels.has(code))) this.labels.set(code, labelFrom(does));
      if (!old) this.words.push({ code, act: what, ...((held || (what === 'other' && this.long.has(code))) && { held: true }), ...(unsure && { unsure }), ...(told && { told }) });
      else {
        if (held) old.held = true;
        if (told) old.told = true;
        if (old.act === what && !unsure) delete old.unsure;
        if (old.act === 'other') old.act = what;
      }
      if (what !== 'other' || !old) break; // "Q or right click": one of them will do
    }
  }

  /** The columns of the table around that are for another device. */
  private others: ReadonlySet<number> | null = null;

  /** Pairs keys with what stands beside them, in the smallest part of the page that has both. Returns what is still alone. */
  private last(el: Element, out: Array<Pair | Turns>, inside = false): Piece[] {
    if (padStrip(el) || padRow(el)) return [null];
    if (el.localName !== 'body' && PAD_ONLY.test(piecesOf(el))) return []; // "Hold View / Create" beside the key that does the same: no name for that key
    if (oneWord(el) || nameOfGame(el)) return [null];
    const hung = el.localName === 'button' ? hungOn(el) : null;
    if (hung) { out.push(hung); return [null]; }
    const slot = slotOf(el);
    if (slot) { out.push(slot); return [null]; }
    const code = el.localName === 'button' ? codeOn(el) : null;
    if (code) {
      const does = (el.getAttribute('aria-label') || el.textContent || '').trim();
      if (/\p{L}{3}/u.test(does) && !onlyKeys(does)) out.push({ keys: [code], does, el, told: true, named: true });
      return [null];
    }
    const around = this.others;
    if (el.localName === 'table') this.others = null;
    let skip: ReadonlySet<Node> | null = null;
    if (el.localName === 'tr') {
      const cells = [...el.childNodes].filter((n) => n.nodeType === 1), heads = cells.flatMap((c, i) => (OTHER_DEVICE.test(c.textContent ?? '') ? [i] : []));
      if (heads.length && cells.length > heads.length + 1) this.others = new Set(heads);
      if (this.others) skip = new Set(cells.filter((_, i) => this.others!.has(i)));
    }
    if (el.localName === 'dl') skip = otherColumns(el);
    const pieces = this.walk(el, out, inside, skip);
    if (el.localName === 'table') this.others = around;
    const sign = el.localName === 'kbd' && pieces.length === 1 ? pieces[0] : null;
    if (sign && 'keys' in sign && sign.keys.length === 1 && /^Key[A-Z]$/.test(sign.keys[0]!)) sign.cap = true;
    return pieces;
  }

  private walk(el: Element, out: Array<Pair | Turns>, inside: boolean, skip: ReadonlySet<Node> | null): Piece[] {
    const pressed = inside || /^(?:button|a)$/.test(el.localName);
    if (el.localName === 'button') { const tip = tipOf(el); if (tip) out.push(tip); }
    let run: Piece[] = [], hold = false;
    const all: Piece[] = [];
    const end = () => {
      if (compassStrip(run)) { all.push(null); run = []; return; }
      for (const told of sentences(run)) out.push({ ...told, pressed, el });
      const found = pairUp(run);
      if (found) { out.push({ ...found, pressed, el }); all.push(null); } else all.push(...run);
      run = [];
    };
    for (const node of el.childNodes) {
      if (skip?.has(node)) continue;
      let pieces: Piece[] = [];
      const before = run.at(-1), more = node.nodeType === 3 && before && 'keys' in before && before.keys.length ? KEYS_MORE.exec((node as Text).data) : null;
      if (more) { (before as { or?: boolean }).or = true; pieces = [{ keys: codesOf(more[1]!) }, ...(more[2] ? this.text(more[2], out, pressed, el) : [])]; }
      else if (node.nodeType === 3) pieces = this.text((node as Text).data, out, pressed, el);
      else if (node.nodeType === 1) {
        const child = node as Element;
        if (/^(?:script|style|noscript|template|svg|canvas|textarea|select|iframe|video)$/i.test(child.localName) || child.localName === 'tab2vr-panel') continue;
        if (child.localName === 'br' || (this.onlySeen && !seen(child))) pieces = [null];
        else pieces = this.last(child, out, pressed);
        // Buttons for fingers, "FIRE | AIM | R": the letter is all that stands on a button of its own, and what the next one does is not about it.
        if (child.localName === 'button' && pieces.length === 1 && pieces[0] && 'keys' in pieces[0] && namedButtons(el) > 0) pieces = [null];
      }
      const last = run.at(-1);
      if (!pieces.length && last && 'keys' in last && /^\s*(?:[/,&+]|or|или)\s*$/.test(node.textContent ?? '')) last.or = true;
      if (last && 'keys' in last && UNIT.test(node.textContent ?? '')) run.pop(); // the gear, and no part of what stands before the speed
      for (const p of pieces) {
        // "Interact | F | hold", "hold | F": how a key is pressed, no name for what it does.
        if (p && 'text' in p && HOW.test(p.text)) { const key = run.at(-1); if (key && 'keys' in key) key.held = true; else hold = true; continue; }
        if (p && 'keys' in p && hold) p.held = true;
        hold = false;
        if (p) run.push(p); else end();
      }
    }
    end();
    // <button><kbd>R</kbd><span></span></button>: the key of this very button, and its name comes later. It has nothing to do with the texts around it.
    if (/^(?:button|a)$/.test(el.localName) && el.childNodes.length > 1 && all.some((p) => p && 'keys' in p) && !all.some((p) => p && 'text' in p)) return [null];
    return all.length > 12 ? [null] : all;
  }

  private dragged(text: string, el: Element): void {
    const looks = DRAG_LOOKS.test(text) || (this.drags && LOOKS.test(text));
    if (!looks && (DRAWS.test(text) || (this.drags && STRIKES.test(text)))) this.draws = true;
    if (looks) { this.dragLooks = true; this.place('drag', el); }
    if (!looks && DRAG_ALONE.test(text)) this.drags = true;
    else if (this.drags && /\p{L}/u.test(text) && !onlyKeys(text)) this.drags = false;
  }

  private text(raw: string, out: Array<Pair | Turns>, pressed: boolean, el: Element): Piece[] {
    // "Shift: boost &nbsp; C: brake": a wide gap ends what the first key does.
    const plain = raw.replace(/(?:\s\u00a0|\u00a0\s)\s*(?=[^\s:]{1,10}(?: ?\/ ?[^\s:]{1,10})?: )/g, ' · ').replace(/\s+/g, ' ').trim(), text = (HAN_ANY.test(plain) ? spaced(plain) : plain).replace(OF_PAD, '');
    if (!text) return plain ? [null] : [];
    if (/^(?:or|или)$/i.test(text)) return []; // between two keys
    if (!pressed) this.dragged(text, el);
    if (/^[IVX]$/.test(text) && inRoman(el, text)) return [null];
    const only = KEYS_ONLY.exec(text);
    if (only) return [{ keys: codesOf(only[1]!), ...(/^\W*hold\s/i.test(text) && { held: true }), ...(/\s\/\s/.test(only[1]!) && { each: only[1]! }) }];
    if (OTHER_KEYS.test(text)) return [{ keys: [] }];
    if (UNIT.test(text)) return [null];
    if (!/[\p{L}]/u.test(text)) return /^[/+,&-]$/.test(text) ? [] : [null]; // a number: a compass, a score
    const parts = text.split(/\s*[·•|;]\s*|[.]\s+|\s{2,}/u).flatMap(byCommas).flatMap(bySlash);
    let found = 0;
    const row: Pair[] = [];
    for (const part of parts) {
      const told = KEYS_TOLD.exec(part), first = told ?? KEYS_FIRST.exec(part), last = first ? null : KEYS_LAST.exec(part);
      const pair = first ? { keys: codesOf(first[1]!), does: first[2]! } : last ? { keys: codesOf(last[2]!), does: last[1]! } : null;
      if (!pair?.keys.length) continue;
      if (first && /^\W*[←→](?!\s*[/,+&]?\s*[←→↑↓])/u.test(part) && (pressed || BACK.test(actOf(pair.does)))) continue; // "← Menu", "→ Map", "← Leave the pond" on a button: it leads there
      // "A new game": a capital letter in a sentence is hardly a key.
      // "H   Use first aid": a gap that the page made on purpose sets the key apart.
      const bare = !told && !/^\s*[A-Z][ \u00a0]{2,}\p{Lu}/u.test(raw) && /^[A-Z] [^—–:=-]/.test(part) && !/^[A-Z] (?:to|for) /.test(part);
      if (bare && (parts.length < 3 || /^[AI] \p{Ll}/u.test(part))) continue; // "I haven't …"
      if (!told && actOf(pair.does) === 'other' && parts.length < 3) continue;
      const p: Pair = { ...pair, pressed, el, ...(told && { told: true }), held: HELD.test(part.slice(0, part.search(EACH_ONE))) };
      out.push(p);
      if (!bare && first) row.push(p);
      found++;
    }
    // "Esc to pause, C for your kit, K for the codex": three keys in a row, each with its use, are a list, and one use that is known vouches for the others.
    if (row.length >= 3 && !pressed && row.some((p) => !/^(?:other|none)$/.test(actOf(p.does)))) for (const p of row) p.named = true;
    if (found) return [null];
    const next = nextOnes(text);
    return next ? [{ text: next[0] }, null, { text: next[1] }] : [{ text }];
  }
}

/** `<dt>keyboard</dt><dd>gamepad</dd><dd></dd> <dt>Shift</dt><dd>LT</dd><dd>sprint</dd>`: a table made of a list, its first row the names of the devices. That row, and what the other rows have for another device. */
function otherColumns(list: Element): Set<Node> | null {
  const rows: Element[][] = [];
  for (const c of [...list.childNodes].filter((n): n is Element => n.nodeType === 1)) { if (c.localName === 'dt') rows.push([c]); else if (c.localName === 'dd') rows.at(-1)?.push(c); }
  const head = rows[0] ?? [], others = head.flatMap((c, i) => (i && OTHER_DEVICE.test(c.textContent ?? '') ? [i] : []));
  if (!others.length || head.length <= others.length + 1) return null;
  return new Set([...head, ...rows.slice(1).flatMap((r) => (r.length === head.length ? others.map((i) => r[i]!) : []))]);
}

/** What stands next to a "I", "V" or "X" where a page numbers its levels or its heroes. */
const NEXT_ROMAN: Record<string, RegExp> = { I: /^(?:II|III)$/, V: /^(?:IV|VI)$/, X: /^(?:IX|XI)$/ };
/** <i>I</i><b>Callum</b> … <i>II</i><b>Lily</b>: numbers, each in an element of its own, and no keys. */
function inRoman(el: Element, text: string): boolean {
  const next = NEXT_ROMAN[text]!;
  let left = 600; // parts of the page: a list of heroes has a few for each
  const has = (e: Element, but: Element | null): boolean => {
    for (const n of e.childNodes) {
      if (n === but || --left < 0) continue;
      if (n.nodeType === 3 ? next.test((n as Text).data.trim()) : n.nodeType === 1 && has(n as Element, null)) return true;
    }
    return false;
  };
  let from: Element | null = null;
  for (let up: Element | null = el, n = 0; up && n < 5 && left > 0; from = up, up = up.parentElement, n++) if (has(up, from)) return true;
  return false;
}

/** "Space up / Q down": two keys, each with what it does. "Space / C: up / down" stays whole. */
function bySlash(part: string): string[] {
  const sides = part.split(/\s+\/\s+/);
  return sides.length === 2 && sides.every((t) => KEYS_FIRST.test(t) && !KEYS_ONLY.test(t) && /\p{L}{2,}$/u.test(t)) ? sides : [part];
}

/** The signs of a gamepad: "RT", "A", "↓", or a picture of the stick. */
const PAD_SIGN = /^(?:[LR][BTS]|[LR][1-3]|[ABXY]|[↑↓←→]|)$/;
/** <kbd>RT</kbd><em>Paddle</em> … <kbd>A</kbd><em>Dive</em>: one line of signs, each with its text after it. They are buttons of a gamepad, and "A" is no key. */
export function padStrip(el: Element): Array<{ sign: string; what: string; own: Element }> | null {
  if ((el.childElementCount ?? 0) < 6) return null;
  const out: Array<{ sign: string; what: string; own: Element }> = [];
  let sign: Element | null = null, shoulder = false, any = 0;
  for (const c of el.children) {
    const signs = c.localName === 'kbd' ? [c] : c.childElementCount && [...c.children].every((k) => k.localName === 'kbd') ? [...c.children] : [];
    if (!signs.length) { const what = sign ? (c.textContent ?? '').replace(/\s+/g, ' ').trim() : ''; if (sign && what.length > 2 && what.length <= 40) out.push({ sign: sign.textContent!.trim(), what, own: sign }); sign = null; continue; }
    for (const k of signs) { const t = (k.textContent ?? '').trim(); if (!PAD_SIGN.test(t)) return null; any++; shoulder ||= /^[LR][BT12]$/.test(t); }
    sign = signs.length === 1 && signs[0]!.textContent?.trim() ? signs[0]! : null;
  }
  return shoulder && any > 2 && out.length > 2 ? out : null;
}

/** A name on a key cap that no keyboard has. */
const PAD_CAP = /^(?:[LR][BT]|[LR]S(?: click)?|[LR][1-3]|d-?pad(?: ?(?:[↑↓←→]|up|down|left|right))?|(?:left|right) (?:stick|bumper|trigger)|(?:menu|view) button)$/i;
const NAMED_PAD = /(?:^|[\s_-])(?:game)?pad(?:$|[\s_-])/i;
const capsIn = (el: Node, out: Element[] = []): Element[] => {
  for (const n of el.childNodes) { if (out.length > 40) break; if (n.nodeType === 1) { if ((n as Element).localName === 'kbd') out.push(n as Element); else capsIn(n, out); } }
  return out;
};
/** Rows of the page, each a cap with its text: "RT  Accelerate", "Left stick  Steer", "Y  Get out". With names of a gamepad among them, and no key, that "Y" is a button too.
 *  Or the page calls the cap one itself: `<kbd class="pad">Y</kbd>`. */
function padRow(el: Element): boolean {
  const caps = [...el.childNodes].filter((n): n is Element => (n as Element).localName === 'kbd'), said = (k: Element) => (k.textContent ?? '').trim(), pads = (k: Element) => PAD_SIGN.test(said(k)) || PAD_CAP.test(said(k));
  if (!caps.length || !caps.every(pads)) return false;
  if (caps.every((k) => NAMED_PAD.test(k.getAttribute?.('class') ?? '') || PAD_CAP.test(said(k)))) return true;
  const list = el.localName === 'body' ? null : el.parentElement, all = list && list.localName !== 'body' ? capsIn(list) : [];
  return all.length > 2 && all.length <= 40 && all.every(pads) && all.some((k) => PAD_CAP.test(said(k)));
}

/** The buttons of a gamepad that are nothing else: "X" is a key as well. */
const PAD_NAME = '(?:[LR][BT123]|view|select|back|create|share|d-?pad (?:up|down|left|right))';
const PAD_ONLY = new RegExp(`^(?:press|hold|tap)\\s+${PAD_NAME}(?:\\s*(?:/|\\bor\\b)\\s*${PAD_NAME})*$`, 'i');
/** The text of a small part of the page with a space between its pieces; "" for more than a hint. `now`: only what can be seen. */
export function piecesOf(el: Element, now = false): string {
  if ((el.textContent ?? '').length > SPOT) return '';
  const out: string[] = [], walk = (e: Element): void => {
    for (const n of e.childNodes) {
      if (n.nodeType === 3) out.push((n as Text).data);
      else if (n.nodeType === 1 && !/^(?:script|style|svg)$/i.test((n as Element).localName) && (!now || seen(n as Element))) walk(n as Element);
    }
  };
  walk(el);
  return out.join(' ').replace(/\s+/g, ' ').trim();
}

/** Between two keys: "[Esc] menu · manual gearbox: [Q]". The first is about the key before it, and the colon hands the other to the next one.
 *  Looked for from the end, not with one pattern: that one tried every way to cut the text, and a long text on the page stopped the game for minutes. */
function nextOnes(text: string): [string, string] | null {
  if (!text.endsWith(':')) return null;
  const at = Math.max(...['·', '•', '|'].map((c) => text.lastIndexOf(c)));
  const before = text.slice(0, Math.max(at, 0)).trimEnd(), after = text.slice(at + 1).trimStart();
  return /\p{L}/u.test(before) && /\p{L}/u.test(after) ? [before, after] : null;
}
/** "Left flipper", and no way to go or to look. */
const SIDED = /^\W*(left|right)\s+((?!(?:turn|move|steer|strafe|lean|look|roll|yaw|bank|go|walk|step|side|arrow|key|click|mouse|button|stick|lane|rotate|tilt|pan|drag|shift|ctrl|control|alt|hand|foot)\b)\p{L}{3,12})\W*$/iu;
const PULLS = /(?:pull|drag)(?: back)?(?:\s*[\/,&]\s*|\s+)(?:and\s+|then\s+)?(?:release|let go)/i; // the words of two elements come without a space between them
const LETTER = /^Key[A-Z]$/;
/** "[enter] skip": on the screen while a film runs that nobody has to see to its end. */
const SKIPS = /^\W*(?:(?:to )?skip(?: (?:the |this )?(?:intro|cut ?-?scene|scene|film|movie))?|пропустить(?: \p{L}+)?)\W*$/iu;
const SKIP_ALONE = 40; // letters: a list of all keys has more
const BEGINS = /^\W*(?:start|play|begin|continue|начать|играть|продолжить)(?!\p{L})/iu;
const SPOT = 160; // letters: more is a list or a whole screen
/** Keys with more than one name in sight at once: "Click: Strike" and "Click: Break free" in a list of controls. That is all they can do, not what they do now. */
function severalOf(named: ReadonlyArray<readonly [code: string, label: string]>): Set<string> {
  const first = new Map<string, string>(), several = new Set<string>();
  for (const [code, label] of named) if ((first.get(code) ?? (first.set(code, label), label)) !== label) several.add(code);
  return several;
}
export const seen = (el: Element): boolean => el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true;

/** "Load shell (R)" on a button that is only a picture: its tooltip has the key, and what it is for. */
const TIP = /^\s*(\p{L}[^()[\]]{1,30}?)\s*[([]([^()[\]]{1,12})[)\]]\s*$/u;
function tipOf(el: Element): Pair | null {
  if (/^(?:radio|tab|option|menuitem\w*)$/.test(el.getAttribute?.('role') ?? '')) return null; // a choice in a menu
  const m = TIP.exec(el.getAttribute?.('title') || el.getAttribute?.('aria-label') || '');
  return m && onlyKeys(m[2]!) ? { keys: codesOf(m[2]!), does: m[1]!, el, told: true, named: true } : null;
}

/** `<div title="Kindle"><svg/><kbd>Q</kbd></div>`: a picture of what the hero can do, its key on it, and its name only in the tooltip. */
function slotOf(el: Element): Pair | null {
  const does = (el.getAttribute?.('title') ?? '').trim(), text = does && el.localName !== 'kbd' ? (el.textContent ?? '').trim() : '';
  if (!/^[A-Z]$/.test(text) || !/^\p{L}[\p{L}\p{N} '’-]{2,30}$/u.test(does) || ![...el.childNodes].some((c) => (c as Element).localName === 'kbd')) return null;
  return { keys: codesOf(text), does, el, told: true, named: true };
}

const CODE = /^(?:Key[A-Z]|Digit\d|Space|Enter|Tab|Escape|(?:Shift|Control|Alt)(?:Left|Right)|Arrow(?:Up|Down|Left|Right))$/;
/** A button for a finger that stands for a key says which in an attribute: `<button data-key="KeyM">Map</button>`. What is on it is no text of its own, "R" and "F" next to it are no table. */
function codeOn(el: Element): string | null {
  for (const { name, value } of el.attributes ?? []) if (name.startsWith('data-') && CODE.test(value)) return value;
  return null;
}

/** `#blast::before { content: "X / " }`: the key stands before the text of the button, but only in the page's style. `[X]`, `X /`, `X:`; a letter
 *  with nothing after it may as well be a button of a gamepad, or the cross that closes a window. */
const HUNG = /^"\s*(?:\[\s*([^\s\[\]"\\]{1,8})\s*\]|([^\s\[\]"\\]{1,8}?)\s*[/:·|–—-])\s*"$/u;
/** Styles are slow to ask for, and what hangs on a button changes only with its class. */
const hangs = new WeakMap<Element, { by: string; code: string | null }>();
function hungOn(el: Element): Pair | null {
  const view = el.ownerDocument?.defaultView, does = (el.textContent ?? '').trim();
  if (!view || does.length > 40 || !/\p{L}{3}/u.test(does) || onlyKeys(does)) return null;
  let known = hangs.get(el);
  if (!known || known.by !== el.className) {
    const m = HUNG.exec(view.getComputedStyle(el, '::before').content), key = m?.[1] ?? m?.[2] ?? '';
    hangs.set(el, (known = { by: el.className, code: /^\p{Lu}/u.test(key) && onlyKeys(key) ? codesOf(key)[0] ?? null : null }));
  }
  return known.code && actOf(does) !== 'none' ? { keys: [known.code], does, el, told: true, named: true } : null;
}

/** The text of an element without that of one inside it: "Cinematic view C" has the letter of its key twice. */
const besides = (el: Element, one: Element): string => [...el.childNodes].map((n) => (n === one ? ' ' : n.nodeType === 1 && n.contains(one) ? besides(n as Element, one) : n.textContent ?? '')).join('');

/** Buttons with a key on them that the game shows at this moment: "[1] Pockets  [2] Jacket". By key, what stands beside it. */
export function offeredIn(root: ParentNode): Map<string, string> {
  const out = new Map<string, string>();
  for (const el of root.querySelectorAll<HTMLButtonElement>('button:has(kbd)')) {
    const caps = el.querySelectorAll('kbd'), cap = caps[0]?.textContent?.trim() ?? '';
    if (caps.length !== 1 || el.disabled || !seen(el) || !el.getClientRects().length) continue;
    const code = /^\d$/.test(cap) ? 'Digit' + cap : onlyKeys(cap) ? codesOf(cap)[0] : undefined;
    const label = labelFrom(besides(el, caps[0]!).replace(/[^\p{L}\p{N})%]+$/u, ''));
    if (code && label && !out.has(code) && !/^(?:none|pause)$/.test(actOf(label)) && !/^(?:Mouse|Button|Wheel|Escape)/.test(code)) out.set(code, label);
  }
  return out;
}

const WHOLE = 20; // letters: as much as a sign shows in one line
/** "Buy/interact/revive" ends with a whole word. */
const cut = (w: string): string => w.slice(0, 19).replace(/\/[^/]*$/, '').slice(0, 18);

/** "Hold, then let go to jump": how it is pressed, and then what for. */
const PRESSED_SO = /^(?:hold|tap|press)(?: (?:it )?down)?\s*[,;]\s*(?:(?:and|then)\s+)*(?:(?:let (?:it )?go|release)(?: it)?\s+(?=to\s))?/iu;
/** "FOUNDRY<span>SHIFT</span>" on a page with the title "FOUNDRY SHIFT — Lock 17": the logo, and no key with a name. */
function nameOfGame(el: Element): boolean {
  const title = el.ownerDocument?.title;
  if (!title || (el.textContent ?? '').length > title.length + 20 || el.querySelector('kbd')) return false;
  const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\d]+/gu, ''), own = plain(el.textContent ?? '');
  return own.length > 3 && title.split(/\s+[^\p{L}\d\s]+\s+|[:|·•—–]\s*/u).some((t) => /[\p{L}\d]\s+[\p{L}\d]/u.test(t.trim()) && plain(t) === own);
}
/** `GL<span>O</span>BE`, `F<i>o</i>rmula`: a name with a letter painted in its middle. No key stands inside a word. */
function oneWord(el: Element): boolean {
  const all = el.childNodes, end = (n: ChildNode | undefined, at: RegExp) => n?.nodeType === 3 && at.test((n as Text).data);
  for (let i = 1; i < all.length - 1; i++) {
    const c = all[i]!;
    if (c.nodeType === 1 && (c as Element).localName !== 'kbd' && end(all[i - 1], /\p{L}$/u) && end(all[i + 1], /^\p{L}/u) && /^\p{L}$/u.test(c.textContent ?? '')) return /^\s*\p{L}{3,}\s*$/u.test(el.textContent ?? '');
  }
  return false;
}

/** "Tap: strike", "click to board": which button it is says the picture beside it. */
const PRESSED_FOR = /^(?:tap|press|click)\s*(?::\s*|\s(?:to\s+)?)(?!(?:to|on|any|again|it|this|that|the|here|and|or|twice)(?!\p{L}))(?=\p{L}{2})/iu;
/** Short enough for a small sign: "Jump / double jump / drop" → "Jump". */
export function labelFrom(does: string): string {
  const s = does.replace(/\([^)]*(?:\)|$)/g, '').trim().replace(PRESSED_SO, '').replace(PRESSED_FOR, '').replace(/^(?:to|for)\s+(?=\p{L}{2})/iu, '').split(/\s*(?:[·•|;:,.]|\s\/\s|\s[—–-]\s)\s*/).find((p) => /\p{L}{2}/u.test(p))?.replace(/\s+/g, ' ') ?? '';
  const plain = s.replace(/(?<=^|\s)(?:the|an?|your)\s+(?=\S)/giu, ''), whole = [s, plain].find((t) => t.length <= (t.includes(' ') ? WHOLE : 18));
  let out = whole ?? '';
  if (!whole) {
    for (const w of s.split(' ')) { if (out && (out + ' ' + w).length > 18) break; out = out ? out + ' ' + w : w.length > 18 ? cut(w) : w; }
    // What is cut off must not leave a word that waits for the next one: "Moves manta's", "Sing to invite".
    out = out.replace(/(?<=\S)\s+\S+['’]s$/u, '').replace(/(?<!(?:^|\s)(?:go|back|return|switch|change|jump))\s+to\s+\p{L}+$/iu, '');
  }
  // "Get in", "Zoom in", "Log on" are whole; "Talk to" and "Look at" wait for a word.
  if (/^(?:get|hop|step|climb|log|sign|zoom|lean|turn|switch|strap|go|come) (?:in|on)$/i.test(out)) return out[0]!.toUpperCase() + out.slice(1);
  if (/^(?:with|using|via|by|and|or)$/i.test(out)) return ''; // "Change anytime with [C]"
  if (/^(?:drs|abs|ers|tcs|esp|hud|gps)$/.test(out)) return out.toUpperCase(); // as every driver knows them
  return out && out[0]!.toUpperCase() + out.slice(1).replace(/(?:\s(?:the|an?|to|on|in|of|and|or|your|this|from|with|for|at|by))+$/i, '');
}

/** Commas are between keys as well as between what they do. */
function byCommas(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(/,\s+/)) {
    const before = out.at(-1);
    if (before !== undefined && (KEYS_ONLY.test(part) || KEYS_ONLY.test(before))) out[out.length - 1] = before + ', ' + part;
    else out.push(part);
  }
  return out;
}

/** Everyone knows that the stick does this. */
const PLAIN = /forward|ahead|back|reverse|move|walk|run|drive|\bgo\b|\bup\b|\bdown\b|accelerat|вперёд|назад|\p{L}* вверх|вниз/iu;
const HOW = /^\s*\(?(?:hold|удерживать)\)?\s*$/i;
const SHORT = 3; // letters: "to", "the"
const known = (pairs: readonly Pair[]) => pairs.filter((p) => actOf(p.does) !== 'other').length;

const PRESS_LAST = /(?:^|\s)(?:press|hold|tap|hit|нажми(?:те)?)(?:\s+the)?\s*$/iu, TO_FIRST = /^(?:key\s+)?(?:to|for|чтобы)\s+(?=\p{L})/iu;
/** "press <kbd>enter</kbd> to start": one sentence, with a sign for the key in the middle of it. Takes them out of `run`. */
function sentences(run: Piece[]): Pair[] {
  const out: Pair[] = [];
  for (let i = run.length - 2; i > 0; i--) {
    const [said, key, then] = [run[i - 1], run[i], run[i + 1]];
    if (!key || !('keys' in key) || !key.keys.length || !said || !('text' in said) || !then || !('text' in then) || !PRESS_LAST.test(said.text) || !TO_FIRST.test(then.text)) continue;
    const before = said.text.replace(PRESS_LAST, '').trim();
    out.unshift({ keys: [...key.keys], does: then.text.replace(TO_FIRST, ''), told: true, held: !!key.held || HELD.test(said.text) });
    run.splice(i - 1, 3, ...(before ? [{ text: before }] : []));
    i--;
  }
  return out;
}

/** How many of the buttons right in here say in words what they do. */
function namedButtons(el: Element): number {
  return [...el.childNodes].filter((n) => (n as Element).localName === 'button' && /\p{L}{3}/u.test(n.textContent ?? '') && !onlyKeys((n.textContent ?? '').trim())).length;
}

/** "Interact / First aid" beside "E / H": as many keys as things to do, each its own. "Jump / double jump" is one thing, and "up / down" a pair. */
function eachOf(keys: string, does: string): Array<{ keys: string; does: string }> | null {
  const k = keys.trim().split(/\s+\/\s+/), d = does.trim().split(/\s+\/\s+/), acts = d.map(actOf);
  if (k.length < 2 || k.length !== d.length || new Set(acts).size !== acts.length || acts.includes('none') || d.some((t) => /^(?:up|down|left|right|in|out|on|off|back)$/i.test(t))) return null;
  return k.map((one, i) => ({ keys: one, does: d[i]! }));
}

/** "S SW W NW N NE E": the points of a compass, no keys with their names. */
function compassStrip(run: Piece[]): boolean {
  const between = run.filter((p) => p && 'text' in p).length;
  return between > 0 && between < run.length && run.every((p) => !p || ('text' in p ? /^(?:[NS]{1,2}|[EW][NS])[EW]$/.test(p.text) : p.keys.every((k) => /^Key[NESW]$/.test(k))));
}

function inTurn(run: Piece[]): Piece[] {
  const out: Piece[] = [];
  for (let i = 0; i < run.length; i++) {
    const one = run[i]!, two = run[i + 1], [keys, said] = one && 'keys' in one ? [one, two] : [two, one];
    const each = keys && 'keys' in keys && keys.each && said && 'text' in said ? eachOf(keys.each, said.text) : null;
    if (!each) { out.push(one); continue; }
    for (const p of each) { const key = { keys: codesOf(p.keys), held: (keys as { held?: boolean }).held }, text = { text: p.does }; out.push(...(one === keys ? [key, text] : [text, key])); }
    i++;
  }
  return out;
}

/** Null: there are only keys, or only texts. */
function pairUp(pieces: Piece[]): Omit<Turns, 'pressed'> | null {
  const run = inTurn(pieces);
  const row: Array<{ keys: string[]; held?: boolean; or?: boolean; many?: boolean; cap?: boolean } | { texts: string[] }> = [];
  for (const p of run) {
    const last = row.at(-1);
    if (!p) continue;
    if ('keys' in p) { if (last && 'keys' in last) { if (!last.or && last.keys.length && p.keys.length) last.many = true; last.keys.push(...p.keys); last.or = p.or; delete last.cap; } else row.push({ keys: [...p.keys], or: p.or, ...(p.held && { held: true }), ...(p.cap && { cap: true }) }); }
    else if (last && 'texts' in last) last.texts.push(p.text);
    else row.push({ texts: [p.text] });
  }
  const [first, end] = [row[0], row.at(-1)];
  if (!row.some((p) => 'keys' in p && p.keys.length) || !row.some((p) => 'texts' in p)) return null;
  const beside = (way: 1 | -1) => row.flatMap((p, i): Pair[] => {
    const other = row[i + way], said = row[i - 1];
    if (!('keys' in p) || !p.keys.length || !other || !('texts' in other)) return [];
    // Only the text right beside it: what is further on belongs to something that we don't know as a key.
    const near = way > 0 ? other.texts : [...other.texts].reverse(), long = near.findIndex((t) => t.length > SHORT) + 1 || near.length;
    const does = (way > 0 ? near.slice(0, long) : near.slice(0, long).reverse()).join(' ');
    return [{ keys: p.keys, does, many: p.many, held: !!p.held || (!!said && 'texts' in said && HELD.test(said.texts.join(' '))), ...(p.cap && { cap: true }) }];
  });
  // Every key has its text in a list that begins with the one and ends with the other.
  const sure = 'keys' in first! === 'keys' in end! ? null : 'keys' in first! ? 'after' : 'before';
  return { after: beside(1), before: beside(-1), sure };
}

/** Which way round the page writes its lists: each as it makes the most sense, and if that does not tell, as the others do. */
function inOrder(found: ReadonlyArray<Pair | Turns>): Pair[] {
  const lists = found.filter((f) => 'after' in f), votes = lists.reduce((n, l) => n + (l.sure === 'before' ? 1 : l.sure ? -1 : 0), 0);
  return found.flatMap((f) => {
    if (!('after' in f)) return [f];
    const lead = known(f.before) - known(f.after), { pressed, el } = f;
    const before = f.sure ? f.sure === 'before' : !f.after.length || (f.before.length > 0 && (lead || votes) > 0);
    return (before ? f.before : f.after).map((p) => ({ ...p, pressed, el, ...(!f.sure && known(f.after) && known(f.before) && { unsure: true }) }));
  });
}

/** "Tap Space when the circle is green": how it is pressed, and nothing of what for. */
const ONLY_PRESS = /^\W*(?:double[- ])?(?:tap|press|click|hit|push)\W*$/iu;
/** Where Escape goes back from a menu, and no pause: "Esc Back", "Esc Garage". */
const STAYS = /pause|resume|menu|option|setting|cursor|mouse|pointer|release|unlock|пауза|меню|настройк|курсор/iu;
/** "[←→] Car  [F] Free run  [Enter] Start  [Esc] Garage": the line under a menu says what the keys do in that menu, and in the game they do something else. */
function inGame(all: Pair[], root: Element): Pair[] {
  const pairs = all.filter((p) => !ONLY_PRESS.test(p.does));
  const alone = new Map<Element | undefined, number>(), lines = new Map<Element, Pair[]>();
  for (const { el } of pairs) alone.set(el, (alone.get(el) ?? 0) + 1);
  for (const p of pairs) {
    // Each key in an element of its own, or all of them in one.
    const line = p.el && (alone.get(p.el) === 1 && p.el !== root ? p.el.parentElement : p.el);
    if (line) lines.set(line, [...(lines.get(line) ?? []), p]);
  }
  const menu = new Set<Pair>();
  for (const line of lines.values()) {
    const at = (code: string) => line.find((p) => p.keys.length === 1 && p.keys[0] === code), enter = at('Enter'), back = at('Escape');
    if (!enter || !back || !/^(?:other|none|again)$/.test(actOf(enter.does)) || STAYS.test(back.does)) continue;
    if (line.some((p) => p.keys.some((k) => /^(?:Key[WASD]|Mouse|Button)/.test(k)))) continue; // a list of all keys
    for (const p of line) menu.add(p);
  }
  return menu.size ? pairs.filter((p) => !menu.has(p)) : pairs;
}
