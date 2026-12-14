import { connectedHost, hostingRecord } from "./hosting-state.js?v=4.7.17";

// Use room events for background scheduling. Operations that change room data
// still read the current authority before writing.
export function observeRoomActivity(obr) {
  const listeners = new Set();
  let connectionId;
  let player;
  let party;
  let metadata;
  let metadataRevision = 0;
  let resyncTimer;
  let stopped = false;

  function read() {
    if (!connectionId || !player || !party || !metadata || stopped) return;
    const self = { id: obr.player.id, connectionId, ...player };
    const players = [self, ...party.filter(member => member.connectionId !== connectionId)];
    const hosting = hostingRecord(metadata);
    return { self, players, metadata, hosting, gm: connectedHost(hosting, players) };
  }

  function notify() {
    const current = read();
    if (current) for (const listener of listeners) listener(current);
  }

  const stops = [
    obr.player.onChange(({ role, metadata: value }) => {
      player = { role, metadata: value };
      notify();
    }),
    obr.party.onChange(value => {
      const signature = players => players.map(({ connectionId, role }) => connectionId + "/" + role).sort().join();
      const topologyChanged = party && signature(party) !== signature(value);
      party = value;
      notify();
      if ((!topologyChanged && hostingRecord(metadata)?.primary !== obr.player.id) || resyncTimer) return;
      resyncTimer = setTimeout(() => {
        resyncTimer = undefined;
        const revision = metadataRevision;
        void Promise.all([obr.room.getMetadata(), obr.player.getConnectionId()]).then(([room, connection]) => {
          if (stopped) return;
          connectionId = connection;
          if (revision === metadataRevision) metadata = room;
          notify();
        }).catch(console.error);
      }, 100);
    }),
    obr.room.onMetadataChange(value => {
      metadataRevision++;
      metadata = value;
      notify();
    }),
  ];
  const ready = Promise.all([
    obr.player.getConnectionId().then(value => { connectionId = value; }),
    Promise.all([obr.player.getRole(), obr.player.getMetadata()]).then(([role, value]) => {
      player ??= { role, metadata: value };
    }),
    obr.party.getPlayers().then(value => { party ??= value; }),
    obr.room.getMetadata().then(value => { metadata ??= value; }),
  ]).then(notify).catch(console.error);
  window.addEventListener("pagehide", () => {
    stopped = true;
    clearTimeout(resyncTimer);
    listeners.clear();
    for (const stop of stops) stop?.();
  }, { once: true });
  return {
    read, ready,
    subscribe(listener) {
      listeners.add(listener);
      const current = read();
      if (current) listener(current);
      return () => listeners.delete(listener);
    },
  };
}
