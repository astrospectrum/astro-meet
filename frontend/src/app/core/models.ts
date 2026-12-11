export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export type RoomType = 'call' | 'broadcast';

export interface RoomInfo {
  code: string;
  title: string | null;
  type: RoomType;
  hostId: string;
  hostName: string;
  isLive: boolean;
  createdAt: string;
}

export interface JoinResponse {
  room: RoomInfo;
  signalingToken: string;
  iceServers: RTCIceServer[];
}

export interface BroadcastItem {
  code: string;
  title: string | null;
  hostName: string;
  createdAt: string;
}

export interface AuthResponse {
  user: User;
}

export interface BroadcastsResponse {
  broadcasts: BroadcastItem[];
}

export interface OkResponse {
  ok: boolean;
}
