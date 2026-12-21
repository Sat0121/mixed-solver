const PROGRESSIVE_PINEAPPLE = {
  variant: "pineapple",
  jokers: 0,
  scoopBonus: 3,
  fantasyland: {
    enabled: true,
    entryCards: { QQ: 14, KK: 15, AA: 16, trips: 17 },
    stayTopTrips: true,
    stayMiddleFullHouse: false,
    stayBottomQuads: true,
    stayCards: 14,
    stayKeepsCards: true
  }
};
const PROGRESSIVE_PINEAPPLE_STAY14 = {
  ...PROGRESSIVE_PINEAPPLE,
  fantasyland: { ...PROGRESSIVE_PINEAPPLE.fantasyland, stayKeepsCards: false, stayCards: 14 }
};
const FLAT_PINEAPPLE = {
  ...PROGRESSIVE_PINEAPPLE,
  fantasyland: { ...PROGRESSIVE_PINEAPPLE.fantasyland, entryCards: { QQ: 14, KK: 14, AA: 14, trips: 14 } }
};
const CLASSIC_OFC = {
  variant: "classic",
  jokers: 0,
  scoopBonus: 3,
  fantasyland: {
    enabled: true,
    entryCards: { QQ: 13, KK: 13, AA: 13, trips: 13 },
    stayTopTrips: true,
    stayMiddleFullHouse: true,
    stayBottomQuads: true,
    stayCards: 13,
    stayKeepsCards: false
  }
};
export {
  CLASSIC_OFC,
  FLAT_PINEAPPLE,
  PROGRESSIVE_PINEAPPLE,
  PROGRESSIVE_PINEAPPLE_STAY14
};
