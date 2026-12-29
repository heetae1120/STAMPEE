// Monthly membership is independent of the lifetime activity level and stamp wallet.
export const membershipTiers = [
  {name:'NEW', min:0}, {name:'BRONZE', min:1}, {name:'SILVER', min:4},
  {name:'GOLD', min:9}, {name:'DIAMOND', min:14},
] as const;
export const scoreLimit=20;
export const mediaNames={blog:'네이버 블로그',instagram:'인스타그램',youtube:'유튜브'} as const;
export const monthlyGoal={applications:10,attendance:5} as const;
