import { memo, useRef, useState } from 'react';
import { AudioLines, BookmarkPlus, Pause, Pencil, Play, Trash2 } from 'lucide-react';
import type { Preset } from '../types';
import { artworkFor, presetSoundIds, type Artwork } from '../lib/scenes';
import CoverPicker from './CoverPicker';
import './ShelfCards.css';

const layerCount = (n: number) => `${n} layer${n === 1 ? '' : 's'}`;

interface MixActions {
  onPlay: (preset: Preset) => void;
  onEdit: (id: string, name: string, artworkId: string) => void;
  onDelete: (id: string) => void;
  isPlaying: boolean;
}

interface CollectionProps extends MixActions {
  presets: Preset[];
  currentId: string | null;
  visiting: boolean;
  navigate: (destination: 'Sounds') => void;
}

export function MixCollection({ presets, currentId, visiting, navigate, ...actions }: CollectionProps) {
  const empty = presets.length === 0;
  if (!visiting && empty) return null;

  return (
    <section id="Mixes" className="section collection" aria-labelledby="mixes-title">
      <div className="section-head">
        <h2 id="mixes-title" tabIndex={-1} className="section-title">Mixes</h2>
        <button type="button" className="build-mix" onClick={() => navigate('Sounds')}>
          <AudioLines size={18} aria-hidden="true" /> Mix sounds
        </button>
      </div>
      {empty ? (
        <div className="empty-mixes">
          <BookmarkPlus size={24} aria-hidden="true" />
          <p>Choose sounds below, then tap <strong>Save mix</strong> in the player.</p>
        </div>
      ) : (
        <div className="mix-list" role="list" aria-labelledby="mixes-title">
          {presets.map(preset => (
            <MixCard key={preset.id} preset={preset} current={currentId === preset.id} {...actions} />
          ))}
        </div>
      )}
    </section>
  );
}

// Keep playback, edit and delete as siblings. Native dialog handles the focus
// trap and returns focus to the edit button without interrupting playback.
const MixCard = memo(function MixCard({ preset, current, isPlaying, onPlay, onEdit, onDelete }: MixActions & {
  preset: Preset;
  current: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const layers = presetSoundIds(preset);
  const cover = artworkFor(preset.artworkId, layers[0]);
  const [draft, setDraft] = useState(preset.name);
  const name = draft.trim();
  const [artwork, setArtwork] = useState<Artwork | null>(null);
  const canSave = artwork !== null && name.length > 0 && (name !== preset.name || artwork !== cover);
  const pause = current && isPlaying;
  const Transport = pause ? Pause : Play;
  return (
    <div role="listitem" className={`mix-card${current ? ' current' : ''}`}>
      <button
        type="button"
        className="mix-card-body"
        onClick={() => onPlay(preset)}
        aria-label={`${pause ? 'Pause' : 'Play'} mix ${preset.name}`}
      >
        <span className="mix-thumb">
          <img src={cover.thumbnail} alt="" className="scene-cover" draggable={false} />
          <Transport size={15} fill="currentColor" aria-hidden="true" />
        </span>
        <span className="mix-name" dir="auto" title={preset.name}>{preset.name}</span>
        <span className="mix-count">
          {current && (pause ? 'Playing · ' : 'Paused · ')}
          {layerCount(layers.length)}
        </span>
      </button>
      <div className="mix-tools">
        <button type="button" aria-label={`Edit mix ${preset.name}`} aria-haspopup="dialog"
          title="Edit mix" onClick={() => {
            setDraft(preset.name);
            setArtwork(cover);
            dialog.current?.showModal();
            input.current?.select();
          }}>
          <Pencil size={17} aria-hidden="true" />
        </button>
        <button type="button" className="mix-del" onClick={() => onDelete(preset.id)}
          aria-label={`Delete mix ${preset.name}`} title="Delete mix">
          <Trash2 size={17} aria-hidden="true" />
        </button>
      </div>
      <dialog ref={dialog} className="mix-edit" aria-label="Edit mix"
        onClose={() => setArtwork(null)}
        onPointerDown={e => { if (e.target === dialog.current) dialog.current?.close(); }}>
        <form onSubmit={e => {
          e.preventDefault();
          if (!canSave) return;
          dialog.current?.close();
          onEdit(preset.id, name, artwork.id);
        }}>
          <h3>{artwork && <img src={artwork.cover} alt="" />}Edit mix</h3>
          <label>
            Mix name
            <input ref={input} value={draft} type="text" dir="auto" maxLength={40}
              autoCorrect="off" spellCheck={false} enterKeyHint="done" autoComplete="off"
              onChange={e => setDraft(e.target.value)} />
          </label>
          {artwork && <CoverPicker value={artwork} onSelect={setArtwork} />}
          <div className="edit-actions">
            <button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
            <button type="submit" disabled={!canSave}>Save changes</button>
          </div>
        </form>
      </dialog>
    </div>
  );
});
