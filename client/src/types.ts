export type RoomStatus = 'empty' | 'uploading' | 'processing' | 'ready' | 'error';

export interface RoomState {
  playing: boolean;
  position: number;
  updatedAt: number;
  status: RoomStatus;
  held?: boolean;
  locked?: boolean;
  holdCount?: number;
  viewerCount?: number;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting';
