// the key of a pair (couple id, or f: + the two ids): shared by the wishes list and the map
export const pairKey = (me, duo, couplePartner, coupleId) => (duo.id === couplePartner?.id && coupleId ? coupleId : `f:${[me.id, duo.id].sort().join(':')}`);
