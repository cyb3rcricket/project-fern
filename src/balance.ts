// Mirrors NUMBERS.md v0.1 PoC subset — change NUMBERS.md and this file in the same commit.

export interface BalanceConfig {
  readonly click: {
    readonly scrap: number;
  };
  readonly tools: {
    readonly reinforcedGloves: {
      readonly name: string;
      readonly scrapCost: number;
      readonly clickMultiplier: number;
    };
    readonly scrapMagnet: {
      readonly name: string;
      readonly scrapCost: number;
      readonly bonusScrap: number;
      readonly bonusEveryNthClick: number;
    };
  };
  readonly automation: {
    readonly salvageBot: {
      readonly name: string;
      readonly baseScrapCost: number;
      readonly costGrowth: number;
      readonly scrapPerSec: number;
      readonly energyDrawPerSec: number;
    };
  };
  readonly power: {
    readonly scavengedSolarPanel: {
      readonly name: string;
      readonly baseScrapCost: number;
      readonly costGrowth: number;
      readonly energyPerSec: number;
    };
  };
  readonly gates: {
    readonly breakTheIceDam: {
      readonly name: string;
      readonly scrapCost: number;
      readonly energyBankedCost: number;
      readonly targetStage: number;
      readonly targetStageName: string;
    };
    readonly sowTheBanks: {
      readonly name: string;
      readonly scrapCost: number;
      readonly targetStage: number;
      readonly targetStageName: string;
    };
  };
  readonly restoration: {
    readonly waterPump: {
      readonly name: string;
      readonly scrapCost: number;
      readonly energyDrawPerSec: number;
      readonly lifePerSec: number;
    };
  };
  readonly offline: {
    readonly rateMultiplier: number;
    readonly capHours: number;
  };
}

export const BALANCE = {
  click: {
    scrap: 1,
  },
  tools: {
    reinforcedGloves: {
      name: 'Reinforced Gloves',
      scrapCost: 10,
      clickMultiplier: 2,
    },
    scrapMagnet: {
      name: 'Scrap Magnet',
      scrapCost: 25,
      bonusScrap: 5,
      bonusEveryNthClick: 10,
    },
  },
  automation: {
    salvageBot: {
      name: 'Salvage Bot',
      baseScrapCost: 50,
      costGrowth: 1.15,
      scrapPerSec: 1,
      energyDrawPerSec: 1,
    },
  },
  power: {
    scavengedSolarPanel: {
      name: 'Scavenged Solar Panel',
      baseScrapCost: 30,
      costGrowth: 1.15,
      energyPerSec: 2,
    },
  },
  gates: {
    breakTheIceDam: {
      name: 'Break the Ice Dam',
      scrapCost: 100,
      energyBankedCost: 20,
      targetStage: 2,
      targetStageName: 'First Water',
    },
    sowTheBanks: {
      name: 'Sow the Banks',
      scrapCost: 150,
      targetStage: 3,
      targetStageName: 'First Green',
    },
  },
  restoration: {
    waterPump: {
      name: 'Water Pump',
      scrapCost: 80,
      energyDrawPerSec: 2,
      lifePerSec: 0.1,
    },
  },
  offline: {
    rateMultiplier: 0.5,
    capHours: 8,
  },
} as const satisfies BalanceConfig;
