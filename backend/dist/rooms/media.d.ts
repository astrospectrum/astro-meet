export interface IceServer {
    urls: string | string[];
    username?: string;
    credential?: string;
}
export declare function useSfu(type: 'call' | 'broadcast'): boolean;
export declare function iceServers(): Promise<IceServer[]>;
