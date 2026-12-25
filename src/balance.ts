// Mirrors NUMBERS.md v0.2 — change NUMBERS.md and this file in the same commit.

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
    readonly cuttingTorch: {
      readonly name: string;
      readonly scrapCost: number;
      readonly clickMultiplier: number;
    };
    readonly crewTraining: {
      readonly name: string;
      readonly scrapCost: number;
      readonly clickMultiplier: number;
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
    readonly haulerBot: {
      readonly name: string;
      readonly baseScrapCost: number;
      readonly costGrowth: number;
      readonly scrapPerSec: number;
      readonly energyDrawPerSec: number;
    };
    readonly deconstructionRig: {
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
    readonly windFrame: {
      readonly name: string;
      readonly baseScrapCost: number;
      readonly costGrowth: number;
      readonly energyPerSec: number;
    };
    readonly coolingLoopTurbine: {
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
    readonly scrubTheSky: {
      readonly name: string;
      readonly scrapCost: number;
      readonly lifeCost: number;
      readonly targetStage: number;
      readonly targetStageName: string;
    };
    readonly wakeTheForest: {
      readonly name: string;
      readonly scrapCost: number;
      readonly lifeCost: number;
      readonly targetStage: number;
      readonly targetStageName: string;
    };
    readonly raiseTheOutpost: {
      readonly name: string;
      readonly scrapCost: number;
      readonly lifeCost: number;
      readonly targetStage: number;
      readonly targetStageName: string;
    };
    readonly depart: {
      readonly name: string;
      readonly requiredStage: number;
      readonly lifetimeLifeRequired: number;
    };
  };
  readonly restoration: {
    readonly waterPump: {
      readonly name: string;
      readonly requiredStage: number;
      readonly scrapCost: number;
      readonly energyDrawPerSec: number;
      readonly lifePerSec: number;
    };
    readonly seedSpreader: {
      readonly name: string;
      readonly requiredStage: number;
      readonly scrapCost: number;
      readonly energyDrawPerSec: number;
      readonly lifePerSec: number;
    };
    readonly rainCatcher: {
      readonly name: string;
      readonly requiredStage: number;
      readonly scrapCost: number;
      readonly energyDrawPerSec: number;
      readonly lifePerSec: number;
    };
    readonly groveTender: {
      readonly name: string;
      readonly requiredStage: number;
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
    cuttingTorch: {
      name: 'Cutting Torch',
      scrapCost: 150,
      clickMultiplier: 2,
    },
    crewTraining: {
      name: 'Crew Training',
      scrapCost: 900,
      clickMultiplier: 3,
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
    haulerBot: {
      name: 'Hauler Bot',
      baseScrapCost: 400,
      costGrowth: 1.15,
      scrapPerSec: 8,
      energyDrawPerSec: 2,
    },
    deconstructionRig: {
      name: 'Deconstruction Rig',
      baseScrapCost: 3000,
      costGrowth: 1.15,
      scrapPerSec: 50,
      energyDrawPerSec: 5,
    },
  },
  power: {
    scavengedSolarPanel: {
      name: 'Scavenged Solar Panel',
      baseScrapCost: 30,
      costGrowth: 1.15,
      energyPerSec: 2,
    },
    windFrame: {
      name: 'Wind Frame',
      baseScrapCost: 45,
      costGrowth: 1.15,
      energyPerSec: 3,
    },
    coolingLoopTurbine: {
      name: 'Cooling-Loop Turbine',
      baseScrapCost: 500,
      costGrowth: 1.15,
      energyPerSec: 15,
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
    scrubTheSky: {
      name: 'Scrub the Sky',
      scrapCost: 200,
      lifeCost: 150,
      targetStage: 4,
      targetStageName: 'Open Sky',
    },
    wakeTheForest: {
      name: 'Wake the Forest',
      scrapCost: 1200,
      lifeCost: 1200,
      targetStage: 5,
      targetStageName: 'Wild Return',
    },
    raiseTheOutpost: {
      name: 'Raise the Outpost',
      scrapCost: 5000,
      lifeCost: 4000,
      targetStage: 6,
      targetStageName: 'Living World',
    },
    depart: {
      name: 'Depart',
      requiredStage: 6,
      lifetimeLifeRequired: 10000,
    },
  },
  restoration: {
    waterPump: {
      name: 'Water Pump',
      requiredStage: 2,
      scrapCost: 80,
      energyDrawPerSec: 2,
      lifePerSec: 0.1,
    },
    seedSpreader: {
      name: 'Seed Spreader',
      requiredStage: 3,
      scrapCost: 120,
      energyDrawPerSec: 3,
      lifePerSec: 0.2,
    },
    rainCatcher: {
      name: 'Rain Catcher',
      requiredStage: 4,
      scrapCost: 350,
      energyDrawPerSec: 4,
      lifePerSec: 0.5,
    },
    groveTender: {
      name: 'Grove Tender',
      requiredStage: 5,
      scrapCost: 1200,
      energyDrawPerSec: 8,
      lifePerSec: 1.5,
    },
  },
  offline: {
    rateMultiplier: 0.5,
    capHours: 8,
  },
} as const satisfies BalanceConfig;
