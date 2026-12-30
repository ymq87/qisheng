import manifest from "./demo-manifest.json";

type DemoMeta = {
  id: string;
  title: string;
  circle: string;
  cover: string;
  description: string;
  tags: string[];
  performers: string[];
  language: string;
  playCount: number;
  offsetDays: number;
  featured: boolean;
  maturity: "all" | "adult";
};

const DEMO_META: DemoMeta[] = [
  {
    id: "QS-0001",
    title: "雨夜慢车",
    circle: "拾雨声场",
    cover: "rain-night.svg",
    description:
      "列车驶出城市，雨点落在车窗上。远处铁轨有节律地轻响，邻座没有人，只有一盏暖灯陪你把今天慢慢放下。\n\n原创合成声景样带，建议佩戴耳机收听。",
    tags: ["雨夜", "白噪音", "列车", "助眠"],
    performers: ["拾雨声场", "林屿"],
    language: "zh-CN",
    playCount: 382,
    offsetDays: 0,
    featured: true,
    maturity: "all",
  },
  {
    id: "QS-0002",
    title: "潮汐与灯塔",
    circle: "南岸声音社",
    cover: "tide-light.svg",
    description:
      "潮水一遍遍漫过礁石，远处的灯塔在雾里明灭。适合睡前、阅读，或任何需要把呼吸放慢的时刻。\n\n原创合成声景样带，建议佩戴耳机收听。",
    tags: ["海浪", "治愈", "失眠", "大自然"],
    performers: ["南岸声音社", "苏禾"],
    language: "zh-CN",
    playCount: 271,
    offsetDays: 1,
    featured: true,
    maturity: "all",
  },
  {
    id: "QS-0003",
    title: "海边的旧书店",
    circle: "纸页电台",
    cover: "sea-bookshop.svg",
    description:
      "推开临海的旧书店，门楣的风铃先替店主说了欢迎。纸页翻动，暖风穿过书架，时间在这里变得很慢。\n\n原创合成声景样带，建议佩戴耳机收听。",
    tags: ["阅读", "环境音", "午后", "治愈"],
    performers: ["纸页电台", "闻溪"],
    language: "zh-CN",
    playCount: 219,
    offsetDays: 2,
    featured: true,
    maturity: "all",
  },
  {
    id: "QS-0004",
    title: "壁炉边的冬夜",
    circle: "松木声景",
    cover: "winter-hearth.svg",
    description:
      "木柴在炉膛里轻响，雪落在窗外没有声音。把房间的灯调暗一点，让火光替你守夜。\n\n原创合成声景样带，建议佩戴耳机收听。",
    tags: ["壁炉", "冬夜", "白噪音", "独处"],
    performers: ["松木声景"],
    language: "zh-CN",
    playCount: 164,
    offsetDays: 4,
    featured: false,
    maturity: "all",
  },
  {
    id: "QS-0005",
    title: "清晨六点的面包店",
    circle: "晨间声场",
    cover: "morning-bakery.svg",
    description:
      "清晨六点，第一炉面包出炉。街角的门一扇扇打开，麦香和脚步声一起，把城市轻轻叫醒。\n\n原创合成声景样带，建议佩戴耳机收听。",
    tags: ["清晨", "城市", "烟火气", "治愈"],
    performers: ["晨间声场", "阿岚"],
    language: "zh-CN",
    playCount: 118,
    offsetDays: 6,
    featured: false,
    maturity: "all",
  },
  {
    id: "QS-0006",
    title: "山间小站",
    circle: "远山拾音",
    cover: "mountain-station.svg",
    description:
      "山谷里的雾气还没散，小站的站牌被风擦亮。鸟鸣从远山传来，一列慢车正穿过晨雾。\n\n原创合成声景样带，建议佩戴耳机收听。",
    tags: ["自然", "旅行", "山谷", "鸟鸣"],
    performers: ["远山拾音", "林屿"],
    language: "zh-CN",
    playCount: 96,
    offsetDays: 8,
    featured: false,
    maturity: "all",
  },
  {
    id: "QS-0007",
    title: "图书馆的午后",
    circle: "纸页电台",
    cover: "library-afternoon.svg",
    description:
      "午后的光斜斜落在书架上，铅笔划过纸页，挂钟不紧不慢。找一个靠窗的座位，把注意力交还给一件小事。\n\n原创合成声景样带，建议佩戴耳机收听。",
    tags: ["专注", "学习", "图书馆", "环境音"],
    performers: ["纸页电台", "闻溪"],
    language: "zh-CN",
    playCount: 73,
    offsetDays: 11,
    featured: false,
    maturity: "all",
  },
  {
    id: "QS-0008",
    title: "深夜便利店",
    circle: "城市回声",
    cover: "late-store.svg",
    description:
      "自动门叮咚一声，冰柜低低地响，深夜的便利店收留了所有不想太早回家的人。\n\n原创合成声景样带，建议佩戴耳机收听。",
    tags: ["夜晚", "城市", "独处", "氛围"],
    performers: ["城市回声", "苏禾"],
    language: "zh-CN",
    playCount: 51,
    offsetDays: 15,
    featured: false,
    maturity: "all",
  },
];

export const DEMO_WORKS = DEMO_META.map((meta) => ({
  ...meta,
  coverKey: `demo/covers/${meta.cover}`,
  coverType: "image/svg+xml",
  tracks: manifest.tracks
    .filter((track) => track.workId === meta.id)
    .sort((a, b) => a.index - b.index)
    .map((track) => ({
      ...track,
      storageKey: `demo/audio/${track.file}`,
      contentType: "audio/mpeg",
      trackNumber: track.index,
    })),
}));

export const DEMO_TRACK_COUNT = manifest.tracks.length;
