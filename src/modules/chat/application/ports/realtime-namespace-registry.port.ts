export interface IRealtimeEmitTarget {
  emit(event: string, payload: unknown): void;
}

export interface IRealtimeRoomTarget extends IRealtimeEmitTarget {
  except(room: string | string[]): IRealtimeEmitTarget;
  disconnectSockets(close?: boolean): void;
}

export interface IRealtimeNamespaceHandle {
  to(room: string | string[]): IRealtimeRoomTarget;
  socketsLeave(room: string | string[]): void;
}

export interface IChatRealtimeNamespaceRegistry {
  registerNamespace(namespace: IRealtimeNamespaceHandle): void;
}
