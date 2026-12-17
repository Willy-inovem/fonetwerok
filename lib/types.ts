export type SiteType = 'POP' | 'ODC' | 'ODP' | 'BUILDING' | 'CUSTOMER' | 'CLOSURE';
export type CableType = 'AERIAL' | 'UNDERGROUND';
export type EndLabel = 'A' | 'B';
export type CoreStatus = 'FREE' | 'USED' | 'RESERVED' | 'DAMAGED';
export type SpliceType = 'FUSION' | 'MECHANICAL';
export type UserRole = 'ADMIN' | 'EDITOR' | 'VIEWER' | 'CLIENT';
export type PortalRole = 'ADMIN' | 'CLIENT';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  createdAt?: string;
}

export interface StoredAuthSession {
  isAuthenticated: boolean;
  portalRole: PortalRole;
  mode: 'live' | 'demo';
  baseUrl: string;
  token: string | null;
  user: AuthUser;
  clientId?: number | null;
  clientName?: string | null;
  siteId?: number | null;
}

export interface Site {
  id: number;
  name: string;
  type: SiteType;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  createdAt?: string;
  updatedAt?: string;
  _count?: {
    clients?: number;
    closures?: number;
    cableEnds?: number;
  };
}

export interface Closure {
  id: number;
  siteId: number | null;
  code: string;
  name: string;
  closureType: string | null;
  latitude: number | null;
  longitude: number | null;
  locationNote: string | null;
  site?: { id: number; name: string; type?: SiteType } | null;
  _count?: {
    splices?: number;
    cableEnds?: number;
  };
}

export interface CableEnd {
  id?: number;
  cableId?: number;
  endLabel: EndLabel;
  siteId: number | null;
  closureId: number | null;
  site?: { id: number; name: string; type: SiteType } | null;
  closure?: { id: number; code: string; name: string } | null;
}

export interface Core {
  id: number;
  tubeId?: number;
  coreNumber: number;
  color: string;
  status: CoreStatus;
  spliceId?: number | null;
}

export interface Tube {
  id?: number;
  cableId?: number;
  tubeNumber: number;
  color: string;
  coreCapacity?: number;
  cores: Core[];
}

export interface Cable {
  id: number;
  code: string;
  name: string;
  cableType: CableType;
  tubeCount: number;
  coreCount: number;
  lengthM: number | null;
  installedAt: string | null;
  createdAt?: string;
  updatedAt?: string;
  ends: CableEnd[];
  tubes?: Tube[];
}

export type EndpointKind = 'CABLE' | 'SITE';

export interface SpliceCoreView {
  id: number;
  cable: { id: number; code: string; name: string };
  tubeNumber: number;
  tubeColor: string;
  coreNumber: number;
  coreColor: string;
  status: CoreStatus;
}

export interface SpliceTargetSite {
  id: number;
  name: string;
  type: SiteType;
}

export interface ConnectionBranch {
  id: number;
  targetKind: EndpointKind;
  targetSite?: SpliceTargetSite | null;
  targetCore?: SpliceCoreView | null;
  cableName: string | null;
  lossDb: number | null;
  note: string | null;
  createdAt?: string;
}

export interface Splice {
  id: number;
  name?: string | null;
  closure: { id: number; code: string; name: string };
  coreA: SpliceCoreView;
  endpointBKind?: EndpointKind;
  coreB: SpliceCoreView | null;
  targetSiteB?: SpliceTargetSite | null;
  spliceType: SpliceType;
  lossDb: number | null;
  trayNo: number | null;
  splicedAt: string | null;
  note: string | null;
  branches?: ConnectionBranch[];
}

export interface ClosureCoresResponse {
  closure: { id: number; code: string; name: string };
  cables: {
    endLabel: EndLabel;
    cable: { id: number; code: string; name: string };
    tubes: {
      tubeNumber: number;
      color: string;
      cores: {
        id: number;
        coreNumber: number;
        color: string;
        status: CoreStatus;
        spliceId: number | null;
      }[];
    }[];
  }[];
}

export interface Client {
  id: number;
  siteId: number;
  name: string;
  status: string;
  site?: { id: number; name: string; type?: SiteType };
}

export interface Circuit {
  id: number;
  clientId: number | null;
  siteAId: number;
  siteBId: number;
  name: string;
  status: string;
  note: string | null;
  client?: { id: number; name: string } | null;
  siteA?: { id: number; name: string; type?: SiteType };
  siteB?: { id: number; name: string; type?: SiteType };
}

export type TopologyMode = 'NETWORK' | 'OBJECT';

export interface TopologyNode {
  id: string;
  type: 'SITE' | 'CLOSURE' | 'CLIENT' | 'CABLE';
  label: string;
  position: { lat: number; lng: number } | null;
  data: Record<string, unknown>;
}

export interface TopologyEdge {
  id: string;
  type: 'CABLE' | 'CABLE_END' | 'CLIENT_LINK' | 'LOCATED_IN';
  source: string;
  target: string;
  label?: string;
  data: Record<string, unknown>;
}

export interface TopologyResponse {
  mode: TopologyMode;
  nodes: TopologyNode[];
  edges: TopologyEdge[];
  stats: { nodes: number; edges: number };
  warnings: string[];
}

export interface TraceLocation {
  type: 'SITE' | 'CLOSURE';
  id: number;
  code?: string;
  name: string;
  siteType?: string;
}

export interface TraceSpliceInfo {
  id: number;
  name?: string | null;
  closure: TraceLocation;
  spliceType: string;
  lossDb: number | null;
  trayNo: number | null;
  isBranch?: boolean;
  branchCableName?: string | null;
  branchNote?: string | null;
}

export interface TraceHop {
  cable: { id: number; code: string; name: string; lengthM: number | null };
  tube: { number: number; color: string };
  core: { id: number; number: number; color: string; status: CoreStatus };
  from: TraceLocation | null;
  to: TraceLocation | null;
  viaSplice: TraceSpliceInfo | null;
}

export type TerminalType = 'SITE' | 'OPEN_END' | 'LOOP' | 'INCONSISTENT' | 'MAX_HOPS';

export interface TraceTerminal {
  type: TerminalType;
  location: TraceLocation | null;
  message?: string;
  viaSplice?: TraceSpliceInfo | null;
}

export interface TracePathSummary {
  hopCount: number;
  cables: string[];
  closures: string[];
  spliceCount: number;
  totalLossDb: number;
  lossComplete: boolean;
  totalLengthM: number;
  lengthComplete: boolean;
  inUse: boolean;
  hasDamagedCore: boolean;
  coreIds: number[];
}

export interface TracePath {
  start: TraceTerminal;
  end: TraceTerminal;
  summary: TracePathSummary;
  hops: TraceHop[];
  branchPaths?: TracePath[];
}

export interface TraceOtherOutcome {
  terminal: TraceTerminal;
  coreCount: number;
}

export interface TraceSitesResponse {
  from: TraceLocation;
  to: TraceLocation;
  totalPaths: number;
  returnedPaths: number;
  paths: TracePath[];
  otherOutcomes: TraceOtherOutcome[];
}

export interface TraceCircuitResponse extends TraceSitesResponse {
  circuit: { id: number; name: string };
}

export interface TraceImpactPathDetail {
  start: TraceTerminal;
  end: TraceTerminal;
  summary: TracePathSummary;
  hops?: TraceHop[];
  matchedCircuits?: { id: number; name: string; clientName?: string | null }[];
  matchedClients?: { id: number; name: string; siteName: string; viaCircuit?: boolean }[];
}

export interface TraceImpactResponse {
  target: { type: 'CABLE' | 'CLOSURE' | 'SITE'; id: number; code?: string; name: string };
  summary: {
    affectedPaths: number;
    affectedSites: number;
    affectedClients: number;
    affectedCircuits: number;
  };
  sites: {
    id: number;
    name: string;
    type: string;
    pathCount: number;
    clients: { id: number; name: string; status: string }[];
    affectedCables?: string[];
    affectedCores?: string[];
  }[];
  clients?: {
    id: number;
    name: string;
    status: string;
    siteId: number;
    siteName: string;
    viaCircuit?: boolean;
  }[];
  circuits: {
    id: number;
    name: string;
    siteAId: number;
    siteBId: number;
    status: string;
    client?: { id: number; name: string } | null;
    pathIndices?: number[];
    affectedCables?: string[];
    affectedCores?: string[];
  }[];
  paths: TraceImpactPathDetail[];
}

export interface CableEndInput {
  siteId?: number;
  closureId?: number;
}

export interface CreateCablePayload {
  code: string;
  name: string;
  cableType?: CableType;
  tubeCount: number;
  coresPerTube: number;
  lengthM?: number;
  installedAt?: string;
  endA: CableEndInput;
  endB: CableEndInput;
}

export interface UpdateCablePayload {
  code?: string;
  name?: string;
  cableType?: CableType;
  tubeCount?: number;
  coresPerTube?: number;
  lengthM?: number;
  installedAt?: string;
  endA?: CableEndInput;
  endB?: CableEndInput;
}

export interface CreateSitePayload {
  name: string;
  type?: SiteType;
  address?: string;
  latitude?: number;
  longitude?: number;
}

export type UpdateSitePayload = Partial<CreateSitePayload>;

export interface CreateClosurePayload {
  code: string;
  name: string;
  siteId?: number;
  closureType?: string;
  latitude?: number;
  longitude?: number;
  locationNote?: string;
}

export interface CreateBranchPayload {
  id?: number;
  targetKind: EndpointKind;
  targetSiteId?: number;
  targetCoreId?: number;
  cableName?: string;
  lossDb?: number;
  note?: string;
}

export type UpdateBranchPayload = Partial<CreateBranchPayload>;

export interface CreateSplicePayload {
  name?: string;
  closureId: number;
  coreAId: number;
  endpointBKind?: EndpointKind;
  coreBId?: number;
  targetSiteBId?: number;
  spliceType?: SpliceType;
  lossDb?: number;
  trayNo?: number;
  splicedAt?: string;
  note?: string;
  branches?: CreateBranchPayload[];
}

export type UpdateSplicePayload = Partial<CreateSplicePayload>;

export interface CreateCircuitPayload {
  name: string;
  siteAId: number;
  siteBId: number;
  clientId?: number;
  status?: string;
  note?: string;
}

export interface CreateClientPayload {
  siteId: number;
  name: string;
  status?: string;
}
