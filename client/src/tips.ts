// Every tip the morning can give, in the order they come when yesterday gave no reason for another.
// To change what a tip says, change its `text` here. One or two short sentences each. Keep each `id`: browsers remember tips by it.

/** Something that happened yesterday and is worth a tip this morning. */
export type Happening = "dry" | "sameCrop" | "alone" | "wallBroken" | "down" | "noAmmo" | "fewStars";

export interface Tip {
  readonly id: string;
  /** A picture from client/public/assets/icons. */
  readonly icon: string;
  readonly text: string;
  /** Shown first on the morning after this happened. */
  readonly after?: Happening;
}

export const TIPS: readonly Tip[] = [
  { id: "good", icon: "quality-good.png", text: "Dark soil, water every day and a neighbor it likes make a crop good." },
  // Before every other tip with a reason: the sign says what stars pay only once two were earned.
  { id: "stars", icon: "crate.png", after: "fewStars", text: "Two stars for a night bring one more find in the morning. Three bring a material too." },
  { id: "water", icon: "water.svg", after: "dry", text: "A crop that gets no water does not grow that night. Water each one once a day." },
  { id: "neighbors", icon: "tomato.png", after: "alone", text: "Carrots grow better beside tomatoes, pumpkins beside carrots, tomatoes beside marigolds." },
  { id: "sameCrop", icon: "field.png", after: "sameCrop", text: "The same crop twice on one tile tires the soil. Plant something else there next time." },
  { id: "rest", icon: "field.png", text: "Tired soil comes back if its tile stays empty for a night." },
  { id: "compost", icon: "compost.png", text: "The heap by the plots turns four spare tops into compost. Compost feeds a tile." },
  { id: "rows", icon: "carrot.png", text: "Three ripe crops of one kind side by side are picked with one press." },
  { id: "vanTip", icon: "van.svg", text: "A full order that stands ready when the van comes earns a tip." },
  { id: "golden", icon: "quality-golden.png", text: "On rich soil a good crop can turn out golden." },
  { id: "worth", icon: "coin.png", text: "Good and golden crops make a dish worth more. A dish of golden crops pays double." },
  { id: "finds", icon: "branch.png", text: "What lies about on the farm in the morning is gone by dusk. Pick it up with E." },
  { id: "boot", icon: "slime.png", text: "A pest that reels can be finished with the boot. That leaves slime or shell for the shop." },
  { id: "weak", icon: "beetle.png", text: "Pests have a weak point: a slug after its lunge, a crow as it pecks, a beetle from behind." },
  { id: "marigold", icon: "marigold.png", text: "Slugs leave the crops beside a marigold alone while they can reach others." },
  { id: "crows", icon: "crow.png", text: "Crows fly over walls. Keep a weapon ready for them." },
  { id: "wall", icon: "wall.png", after: "wallBroken", text: "A bitten wall can be mended: hold E beside it. Each mend takes a pumpkin seed." },
  { id: "down", icon: "belt-medic.png", after: "down", text: "When one of you is down, the other holds E beside them to help them up." },
  { id: "ammo", icon: "ammo-carrot.png", after: "noAmmo", text: "Each harvest brings ammunition: carrots for the crossbow, tomatoes for the mortar, pumpkins for the blunderbuss." },
  { id: "thornbush", icon: "thornbush.png", text: "Slugs that crawl through a thornbush are hurt and slowed." },
  { id: "mushrooms", icon: "mushrooms.png", text: "Mushrooms by the fence go in your pocket. Eat one with E when you are hurt, or throw it to your partner with G." },
  { id: "raise", icon: "coin.png", text: "Three full orders in a row raise what the van pays." },
  { id: "bell", icon: "clock.png", text: "Done early? Ring the bell at the well and night comes sooner." },
  { id: "dodge", icon: "boots-grippy.png", text: "A dodge at the last moment gives back stamina and makes your next shot hit harder." },
];
