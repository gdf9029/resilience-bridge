export type Severity = 'critical' | 'high' | 'elevated' | 'normal';
export type ShipmentStatus = 'action-required' | 'watch' | 'on-track';

export interface Disruption {
  id: string;
  title: string;
  location: string;
  severity: Severity;
  confidence: number;
  sourceCount: number;
  updatedMinutesAgo: number;
  coordinates: [number, number];
  affectedShipmentIds: string[];
  evidence: string[];
}

export interface Shipment {
  id: string;
  reference: string;
  product: string;
  batch: string;
  origin: string;
  destination: string;
  status: ShipmentStatus;
  statusLabel: string;
  carrier: string;
  vessel: string;
  container: string;
  quantity: string;
  valueUsd: number;
  temperatureRange: string;
  temperatureNow: string;
  bufferHours: number;
  originalEta: string;
  currentEta: string;
  routeRisk: number;
  disruptionId: string | null;
  route: Array<[number, number]>;
}

export interface RecoveryScenario {
  id: string;
  name: string;
  summary: string;
  etaDeltaDays: number;
  addedCostUsd: number;
  residualRisk: number;
  serviceLevelPct: number;
  emissionsDeltaPct: number;
  temperatureBufferHours: number;
  hardConstraintBreaches: string[];
  route: Array<[number, number]>;
  actions: string[];
}

export const DISRUPTIONS: readonly Disruption[] = [
  {
    id: 'hormuz-security',
    title: 'Strait of Hormuz access degradation',
    location: 'Persian Gulf',
    severity: 'critical',
    confidence: 91,
    sourceCount: 7,
    updatedMinutesAgo: 4,
    coordinates: [56.35, 26.55],
    affectedShipmentIds: ['RB-2047', 'RB-2053'],
    evidence: [
      'AIS traffic density is 63% below the 30-day baseline.',
      'Two carrier advisories suspended Jebel Ali calls.',
      'Maritime security bulletin raised the corridor to critical.',
    ],
  },
  {
    id: 'red-sea-security',
    title: 'Red Sea security escalation',
    location: 'Bab el-Mandeb',
    severity: 'high',
    confidence: 87,
    sourceCount: 5,
    updatedMinutesAgo: 11,
    coordinates: [43.32, 12.62],
    affectedShipmentIds: ['RB-2061'],
    evidence: [
      'Carrier routing notices indicate renewed Cape diversions.',
      'War-risk premium moved above the internal escalation threshold.',
    ],
  },
  {
    id: 'mombasa-congestion',
    title: 'Mombasa berth congestion',
    location: 'Kenya',
    severity: 'elevated',
    confidence: 78,
    sourceCount: 3,
    updatedMinutesAgo: 22,
    coordinates: [39.66, -4.04],
    affectedShipmentIds: ['RB-2047'],
    evidence: [
      'Median anchorage wait reached 38 hours.',
      'Terminal dwell time is 1.7 days above the seasonal baseline.',
    ],
  },
];

export const SHIPMENTS: readonly Shipment[] = [
  {
    id: 'RB-2047',
    reference: 'BLR–NBO / 2408-17',
    product: 'Insulin glargine pens',
    batch: 'IGP-7A219',
    origin: 'Bengaluru, India',
    destination: 'Nairobi, Kenya',
    status: 'action-required',
    statusLabel: 'Action required',
    carrier: 'Maersk',
    vessel: 'MAERSK SENTOSA',
    container: 'MRKU 418221-9',
    quantity: '48,000 pens',
    valueUsd: 1_840_000,
    temperatureRange: '2–8°C',
    temperatureNow: '4.1°C',
    bufferHours: 104,
    originalEta: '19 Sep',
    currentEta: '28 Sep',
    routeRisk: 84,
    disruptionId: 'hormuz-security',
    route: [
      [77.59, 12.97],
      [72.88, 19.08],
      [67.2, 20.1],
      [58.8, 24.6],
      [55.27, 25.2],
      [56.35, 26.55],
      [57.1, 22.1],
      [50.2, 10.4],
      [43.9, 1.2],
      [39.66, -4.04],
      [36.82, -1.29],
    ],
  },
  {
    id: 'RB-2053',
    reference: 'HYD–DAR / 2408-22',
    product: 'mRNA vaccine vials',
    batch: 'MRN-44C08',
    origin: 'Hyderabad, India',
    destination: 'Dar es Salaam, Tanzania',
    status: 'watch',
    statusLabel: 'Watch',
    carrier: 'CMA CGM',
    vessel: 'CMA CGM TITUS',
    container: 'CGMU 771920-3',
    quantity: '16,800 vials',
    valueUsd: 2_310_000,
    temperatureRange: '-25–-15°C',
    temperatureNow: '-20.3°C',
    bufferHours: 168,
    originalEta: '24 Sep',
    currentEta: '27 Sep',
    routeRisk: 61,
    disruptionId: 'hormuz-security',
    route: [
      [78.49, 17.38],
      [80.27, 13.08],
      [80.2, 8.2],
      [72.1, 4.1],
      [51.1, -2.2],
      [39.2, -6.79],
    ],
  },
  {
    id: 'RB-2061',
    reference: 'RTM–MBA / 2408-31',
    product: 'Oncology biologics',
    batch: 'ONC-91P14',
    origin: 'Rotterdam, Netherlands',
    destination: 'Mombasa, Kenya',
    status: 'watch',
    statusLabel: 'Watch',
    carrier: 'Hapag-Lloyd',
    vessel: 'BERLIN EXPRESS',
    container: 'HLXU 204663-1',
    quantity: '7,200 cartons',
    valueUsd: 4_920_000,
    temperatureRange: '2–8°C',
    temperatureNow: '5.0°C',
    bufferHours: 132,
    originalEta: '02 Oct',
    currentEta: '09 Oct',
    routeRisk: 67,
    disruptionId: 'red-sea-security',
    route: [
      [4.48, 51.92],
      [-5.7, 36.0],
      [15.2, 35.6],
      [32.55, 29.97],
      [36.0, 20.1],
      [43.32, 12.62],
      [46.8, 2.4],
      [39.66, -4.04],
    ],
  },
  {
    id: 'RB-2068',
    reference: 'BOM–ADD / 2408-36',
    product: 'Rapid diagnostic kits',
    batch: 'RDK-11B72',
    origin: 'Mumbai, India',
    destination: 'Addis Ababa, Ethiopia',
    status: 'on-track',
    statusLabel: 'On track',
    carrier: 'Ethiopian Cargo',
    vessel: 'ET-AVN airfreight',
    container: 'AKE 88214 ET',
    quantity: '32,000 kits',
    valueUsd: 680_000,
    temperatureRange: '15–25°C',
    temperatureNow: '19.7°C',
    bufferHours: 240,
    originalEta: '30 Aug',
    currentEta: '30 Aug',
    routeRisk: 18,
    disruptionId: null,
    route: [
      [72.88, 19.08],
      [38.76, 8.98],
    ],
  },
];

export const RECOVERY_SCENARIOS: readonly RecoveryScenario[] = [
  {
    id: 'wait-and-protect',
    name: 'Hold at Jebel Ali',
    summary: 'Retain the booked sailing and extend powered reefer storage while access recovers.',
    etaDeltaDays: 8.6,
    addedCostUsd: 18_000,
    residualRisk: 76,
    serviceLevelPct: 63,
    emissionsDeltaPct: 4,
    temperatureBufferHours: -18,
    hardConstraintBreaches: ['Cold-chain reserve exhausted 18 hours before delivery'],
    route: SHIPMENTS[0]?.route ?? [],
    actions: ['Secure powered reefer slot', 'Revalidate data logger', 'Hold downstream delivery window'],
  },
  {
    id: 'colombo-reroute',
    name: 'Colombo sea reroute',
    summary: 'Avoid Hormuz via Colombo transshipment and a direct East Africa feeder.',
    etaDeltaDays: 4.2,
    addedCostUsd: 86_000,
    residualRisk: 23,
    serviceLevelPct: 91,
    emissionsDeltaPct: 12,
    temperatureBufferHours: 46,
    hardConstraintBreaches: [],
    route: [
      [77.59, 12.97],
      [72.88, 19.08],
      [78.2, 7.1],
      [79.85, 6.93],
      [64.0, 1.0],
      [50.3, -3.0],
      [39.66, -4.04],
      [36.82, -1.29],
    ],
    actions: ['Cancel Jebel Ali transshipment', 'Book Colombo feeder', 'Reserve Mombasa priority plug'],
  },
  {
    id: 'partial-airbridge',
    name: '30% emergency airbridge',
    summary: 'Fly priority cartons to Nairobi and reroute the balance through Colombo.',
    etaDeltaDays: 1.3,
    addedCostUsd: 214_000,
    residualRisk: 14,
    serviceLevelPct: 98,
    emissionsDeltaPct: 72,
    temperatureBufferHours: 71,
    hardConstraintBreaches: ['Cost exceeds the automatic-action threshold by $64k'],
    route: [
      [77.59, 12.97],
      [36.82, -1.29],
    ],
    actions: ['Prioritize 14,400 pens', 'Book validated active containers', 'Reroute remaining units via Colombo'],
  },
  {
    id: 'inventory-bridge',
    name: 'Inventory bridge + Colombo',
    summary: 'Transfer five days of stock from Addis Ababa and reroute the ocean shipment via Colombo.',
    etaDeltaDays: 2.1,
    addedCostUsd: 126_000,
    residualRisk: 18,
    serviceLevelPct: 99,
    emissionsDeltaPct: 28,
    temperatureBufferHours: 58,
    hardConstraintBreaches: [],
    route: [
      [77.59, 12.97],
      [72.88, 19.08],
      [79.85, 6.93],
      [64.0, 1.0],
      [50.3, -3.0],
      [39.66, -4.04],
      [36.82, -1.29],
      [38.76, 8.98],
      [36.82, -1.29],
    ],
    actions: ['Transfer five days of Addis inventory', 'Book Colombo feeder', 'Prioritize county hospital allocation'],
  },
];
