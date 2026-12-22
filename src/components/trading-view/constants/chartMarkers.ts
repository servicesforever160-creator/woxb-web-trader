import { ArrowUpRight, Cat, Flag, Hand, Heart, Lightbulb, Rocket, Shapes, Smile, Trophy, Utensils, Volleyball, Zap } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export const markerTabs = ["Emojis", "Stickers", "Icons"] as const;
export type MarkerTab = typeof markerTabs[number];
export type ChartMarker = { kind: MarkerTab; text: string };

// Split on spaces to keep multi-codepoint symbols together.
function group(label: string, icon: LucideIcon, symbols: string) {
  return { label, icon, items: symbols.trim().split(/\s+/) };
}

export const markerGroups = {
  Emojis: [
    group("Smiles & people", Smile, `
      😀 😃 😄 😁 😆 😅 😂 🤣 ☺️ 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🤩 🥳 😏 😒 😞 😔
      😟 😕 🙁 ☹️ 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🤭 🤫 🤥 😶 😐 😑 😬 🙄 😯 😦
      😧 😮 😲 🥱 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕 🤑 🤠 😈 👿 👹 👺 🤡 💩 👻 💀 ☠️ 👽 👾 🤖 🎃 😺 😸 😹 😻 😼
      😽 🙀 😿 😾 👋 🤚 🖐️ ✋ 🖖 👌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 👐 🤲 🤝 🙏 ✍️ 💪 💅
      👀 👁️ 👂 👃 🧠 🦷 👄 👶 🧒 👦 👧 🧑 👨 👩 👴 👵 👮 👷 💂 🕵️ 👩‍💻 👨‍💻 👩‍🚀 👨‍🚀 🦸 🦹 🤷 🙋 🙅 🙆 🤦 🕺 💃 🏃 🚶 🧘
    `),
    group("Animals & nature", Cat, `
      🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐒 🐔 🐧 🐦 🐤 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌 🐞
      🐢 🐍 🦎 🦖 🐙 🦀 🐠 🐬 🐳 🐋 🦈 🐊 🐆 🐅 🦍 🐘 🦏 🐂 🐃 🐄 🐎 🐏 🐐 🐕 🐈 🐇 🐾 🐉 🌵 🎄 🌲 🌳 🌴 🌱 🌿 ☘️
      🍀 🍁 🍂 🌹 🌷 🌸 🌻 🌼 🌍 🌕 🌙 ⭐ 🌟 ✨ ⚡ ☄️ 💥 🔥 🌈 ☀️ 🌤️ ☁️ ⛈️ ❄️ 💨 💧 🌊
    `),
    group("Food & drink", Utensils, `
      🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍈 🍒 🍑 🥭 🍍 🥝 🍅 🥑 🥦 🥕 🌽 🌶️ 🥒 🥔 🍞 🥐 🥨 🧀 🥚 🍳 🥞 🥓 🍔 🍟 🍕 🌭 🌮
      🍜 🍣 🍤 🍙 🍿 🍩 🍪 🎂 🍰 🧁 🍫 🍬 🍭 🍯 🍦 ☕ 🍵 🥤 🍷 🍺 🥂 🍽️
    `),
    group("Activities", Volleyball, `
      ⚽ 🏀 🏈 ⚾ 🎾 🏐 🏉 🎱 🏓 🏸 🏒 🏏 ⛳ 🏹 🎣 🥊 🛹 🎿 🏋️ 🚴 🏄 🏊 🏆 🥇 🥈 🥉 🏅 🎖️ 🎯 🎲 🎳 🎮 🧩 ♟️ 🎨 🎭 🎬 🎤 🎧 🎹 🎸 🥁 🎺 🎻 🎪
    `),
    group("Travel & places", Rocket, `
      🚗 🚕 🚌 🚎 🏎️ 🚓 🚑 🚒 🚚 🚜 🏍️ 🚲 🛴 🚦 🚧 🚨 ⛽ 🚂 🚆 🚇 ✈️ 🛫 🛬 🚁 🚀 🛸 🛰️ ⛵ 🚢 ⚓ 🗺️ 🗽 🗼 🏰 🏠 🏢 🏦 🏛️ 🏟️ ⛺ 🏖️ 🏝️ 🌋 🏔️ 🌅 🌇 🌃 🌉 🌌
    `),
    group("Objects", Lightbulb, `
      ⌚ 📱 💻 🖥️ ⌨️ 🖨️ 📷 📺 📻 ⏰ ⏳ ⌛ 📡 🔋 🔌 💡 🔦 💎 💵 💶 💷 💴 💰 💸 🪙 💳 ⚖️ 🧰 🔧 🔨 ⚙️ 🧲 🔑 🔐 🔒 🔓 🎁 🎉 🎊 🎈
      📩 📦 📢 🔔 📚 📖 📅 📈 📉 📊 📋 📌 📍 ✂️ 🖊️ 📝 🔎 🔭 🕯️ 💣 🛡️
    `),
    group("Symbols", Heart, `
      ❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 ✅ ❌ ⭕ 🛑 ⛔ 🚫 ⚠️ ❗ ❓ ‼️ 💲 ♻️ 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🟩 🟥 🟦 🔺 🔻 🔷 🔶
      ⬆️ ↗️ ➡️ ↘️ ⬇️ ↙️ ⬅️ ↖️ ↔️ ↕️ 🔄 🔃 ▶️ ⏸️ ⏹️ ⏫ ⏬ 0️⃣ 1️⃣ 2️⃣ 3️⃣ 4️⃣ 5️⃣ 6️⃣ 7️⃣ 8️⃣ 9️⃣ 🔟
    `),
    group("Flags", Flag, "🏁 🚩 🎌 🏴 🏳️ 🏳️‍🌈 🏴‍☠️"),
  ],
  Stickers: [
    group("Markets", Trophy, "🐂 🐻 🚀 🌕 💎 💰 🤑 📈 📉 🎯 🏆 🥇 💸 ⚡ 🔥 🐳 🪙 🏦 💵 💯"),
    group("Reactions", Smile, "🥳 😎 😂 🤩 🤔 😱 🤯 🥶 😡 😭 🤓 🤖 👀 💀 👑 😍 🤠 🥴 🦄 🐸"),
    group("Gestures", Hand, "👍 👎 👏 🙏 💪 👊 🤝 👌 🤞 👉 👈 👇 👆 ✋ ✌️"),
    group("Signals", Zap, "✅ ❌ 🛑 ⚠️ ⏳ ⏰ 🔔 💡 📌 🔒 🔑 💣 💥 ⭐ ❤️"),
  ],
  Icons: [
    group("Arrows", ArrowUpRight, "↑ ↗ → ↘ ↓ ↙ ← ↖ ↔ ↕ ⇧ ⇨ ⇩ ⇦ ⇄ ⇅ ↻ ↺ ➜ ➤ ➟ ➠ ➢ ↪ ↩ ⇒ ⇐"),
    group("Shapes", Shapes, "▲ △ ▼ ▽ ▶ ▷ ◀ ◁ ◆ ◇ ● ○ ◉ ◎ ■ □ ▣ ▪ ▫ ★ ☆ ✦ ✧ ✚ ✖ ✓ ✔ ✗ ✘ ✱ ✳ ※ ✪ ⊕ ⊗ ⊙"),
    group("Symbols", Heart, "♥ ♡ ♦ ♠ ♣ ♛ ♜ ♞ ♟ ☀ ☁ ☂ ☃ ☺ ☹ ☾ ⚑ ⚐ ⚠ ⚡ ✈ ✉ ✎ ☎ ♫ ♪ ☑"),
    group("Finance & math", Trophy, "$ € £ ¥ ₹ ₿ ₩ ₽ ₺ + − ± × ÷ = ≠ ≈ < > ≤ ≥ ∞ % ‰ ∑ ∆ √ π"),
  ],
};
