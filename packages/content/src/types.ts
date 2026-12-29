export type TileType =
  | "go"
  | "street"
  | "station"
  | "utility"
  | "tax"
  | "chance"
  | "fortune"
  | "jail"
  | "rest"
  | "gotojail";

export type GroupId = "brown" | "sky" | "pink" | "orange" | "red" | "yellow" | "green" | "navy";

export interface GroupDefinition {
  id: GroupId;
  nameBn: string;
  nameEn: string;
  color: string;
  houseCost: number;
  hotelRent: number;
}

export interface BoardTile {
  id: number;
  type: TileType;
  nameBn: string;
  nameEn: string;
  group?: GroupId;
  price?: number;
  rent?: readonly number[];
  houseCost?: number;
  tax?: number;
}

export type CardDeck = "chance" | "fortune";

export type CardEffect =
  | { kind: "moveTo"; tile: number }
  | { kind: "moveBy"; steps: number }
  | { kind: "moveNearest"; target: "station" | "utility" }
  | { kind: "money"; amount: number }
  | { kind: "collectEach"; amount: number }
  | { kind: "payEach"; amount: number }
  | { kind: "goToJail" }
  | { kind: "jailFree" }
  | { kind: "repairs"; perHouse: number; perHotel: number };

export interface CardDef {
  id: string;
  deck: CardDeck;
  titleBn: string;
  titleEn: string;
  textBn: string;
  textEn: string;
  effect: CardEffect;
}
