// Panneau tableau des quêtes (disponibles / en cours / chasses).

import type { GameState } from '../../types/game';
import type { GameActions } from '../../game/useGame';
import Icon from '../Icon';

export default function QuestPanel({ state, actions, onClose }: { state: GameState; actions: GameActions; onClose: () => void }) {
  const { available, accepted } = state.quests;
  // Quêtes de chasse de la ville courante (1 par donjon adjacent).
  const hunts = (state.party.huntQuests ?? []).filter((h) => h.hubId === state.hub.id);
  return (
    <div className="panel-scroll">
      <h5>Disponibles</h5>
      {available.length === 0 ? (
        <p className="hint">Aucune quête disponible.</p>
      ) : (
        <ul className="quest-list">
          {available.map((q) => (
            <li key={q.id}>
              <div className="quest-head">
                <span className="quest-name">{q.name}</span>
                <button onClick={() => actions.acceptQuest(q.id)}>Accepter</button>
              </div>
              {q.giver && <div className="quest-giver">« {q.giver.dialogue} »</div>}
              <div className="quest-reward">Récompense : {q.reward.description}</div>
            </li>
          ))}
        </ul>
      )}
      {accepted.length > 0 && (
        <>
          <h5>En cours</h5>
          <ul className="quest-list">
            {accepted.map((q) => (
              <li key={q.id}>
                <div className="quest-name">{q.name}</div>
                <ul className="quest-steps">
                  {q.steps.map((s) => (
                    <li key={s.id} className={s.done ? 'done' : ''}>
                      {s.done ? '✓' : '○'} {s.description}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
      {hunts.length > 0 && (
        <>
          <h5><Icon k="bow" size={16} /> Chasse</h5>
          <ul className="quest-list">
            {hunts.map((h) => {
              const pct = Math.min(100, Math.round((h.kills / h.totalKills) * 100));
              return (
                <li key={h.id}>
                  <div className="quest-head">
                    <span className="quest-name">Chasse aux {h.family}s (rang {h.rank})</span>
                  </div>
                  <div className="quest-reward hunt-targets">
                    Cibles : {h.monsters.join(", ")}
                  </div>
                  <div className="quest-reward">
                    {h.kills}/{h.totalKills} tués · +{h.xpPerKill} XP/kill
                  </div>
                  <div className="hunt-progress">
                    <div className="hunt-progress-bar" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="quest-reward">
                    Paliers atteints : {h.milestonesReached.length}/10
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <button onClick={onClose} style={{ marginTop: 8 }}>Fermer</button>
    </div>
  );
}
