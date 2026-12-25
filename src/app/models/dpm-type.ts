export interface DPMGroup {
  active?: boolean;
  revision?: number;
  id?: string;
  groupName: string;
  dpms: DPMType[];
}

export interface DPMType {
  active?: boolean;
  revision?: number;
  id: number;
  name: string;
  points: number;
  dpmColor?: {
    colorId: number;
    hexCode: string;
  };
}
