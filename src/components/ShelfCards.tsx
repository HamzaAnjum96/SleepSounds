import { memo, useLayoutEffect, useRef, useState } from 'react';
import { AudioLines, BookmarkPlus, Pause, Pencil, Play, Trash2 } from 'lucide-react';
import type { Preset } from '../types';
import { artworkFor, presetSoundIds, type Artwork, type Scene, type SceneArt } from '../lib/scenes';
import { RowControls, SceneCard } from './Landscape';
import CoverPicker from './CoverPicker';
import './ShelfCards.css';

interface MixActions {
  onPlay: (preset: Preset) => void;
  onEdit: (id: string, name: string, artworkId: string) => void;
  onDelete: (id: string) => void;
  isPlaying: boolean;
}

interface CollectionProps extends MixActions {
  presets: Preset[];
  favorites: Scene[];
  sceneArt: SceneArt;
  onFavorite: (id: string) => void;
  currentId: string | null;
  visiting: boolean;
  navigate: (destination: 'Sounds') => void;
}

export function SavedCollection({ presets, favorites, sceneArt, onFavorite, currentId, visiting, navigate, ...actions }: CollectionProps) {
  const count = presets.length + favorites.length;
  const strip = useRef<HTMLDivElement>(null);
  const newest = presets[presets.length - 1]?.id;
  useLayoutEffect(() => {
    if (newest) strip.current?.scrollTo({ left: 0, behavior: 'instant' });
  }, [newest]);
  if (!visiting && !count) return null;

  return (
    <section id="Saved" className="section shelves collection" aria-labelledby="saved-title">
      <div className="section-head">
        <h2 id="saved-title" tabIndex={-1} className="section-title">Saved</h2>
        <div className="browse-actions">
          <button type="button" className="build-mix" onClick={() => navigate('Sounds')}>
            <AudioLines size={18} aria-hidden="true" /> Mix sounds
          </button>
          {count > 0 && <RowControls strip={strip} count={count} label="saved items" />}
        </div>
      </div>
      {count === 0 ? (
        <div className="empty-mixes">
          <BookmarkPlus size={24} aria-hidden="true" />
          <p>Tap the heart on a scene or choose sounds and tap <strong>Save mix</strong>.</p>
        </div>
      ) : (
        <div className="scene-row" ref={strip} role="list" aria-labelledby="saved-title">
          {[...presets].reverse().map(preset => (
            <MixCard key={preset.id} preset={preset} current={currentId === preset.id} {...actions} />
          ))}
          {favorites.map(scene => (
            <SceneCard key={scene.id} scene={scene} artwork={sceneArt[scene.id]} saved onFavorite={onFavorite}
              current={currentId === scene.id} playing={actions.isPlaying} onPlay={actions.onPlay} />
          ))}
        </div>
      )}
    </section>
  );
}

const MixCard = memo(function MixCard({ preset, current, isPlaying, onPlay, onEdit, onDelete }: MixActions & {
  preset: Preset;
  current: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const cover = artworkFor(preset.artworkId, presetSoundIds(preset)[0]);
  const [draft, setDraft] = useState(preset.name);
  const name = draft.trim();
  const [artwork, setArtwork] = useState<Artwork | null>(null);
  const canSave = artwork !== null && name.length > 0 && (name !== preset.name || artwork !== cover);
  const pause = current && isPlaying;
  const Transport = pause ? Pause : Play;
  return (
    <div role="listitem" className="scene-item mix-card">
      <button
        type="button"
        className={`scene-card mix-card-body${current ? ' current' : ''}`}
        onClick={() => onPlay(preset)}
        aria-label={`${pause ? 'Pause' : 'Play'} mix ${preset.name}`}
      >
        <img src={cover.thumbnail} alt="" className="scene-cover" draggable={false} />
        {current && <span className="scene-status">{pause ? <AudioLines size={15} /> : <Pause size={14} />}{pause ? 'Playing' : 'Paused'}</span>}
        <span className="scene-info">
          <span className="scene-name mix-name" dir="auto" title={preset.name}>{preset.name}</span>
        </span>
        <span className="scene-action"><Transport size={15} fill="currentColor" aria-hidden="true" /></span>
      </button>
      <button type="button" className="card-heart mix-edit-button" aria-label={`Edit mix ${preset.name}`} aria-haspopup="dialog"
        title="Edit mix" onClick={() => {
          setDraft(preset.name);
          setArtwork(cover);
          dialog.current?.showModal();
          input.current?.select();
        }}>
        <Pencil size={17} aria-hidden="true" />
      </button>
      <dialog ref={dialog} className="mix-edit" aria-label="Edit mix"
        onClose={() => setArtwork(null)}
        onPointerDown={e => { if (e.target === dialog.current) dialog.current?.close(); }}>
        <form onSubmit={e => {
          e.preventDefault();
          if (!canSave) return;
          dialog.current?.close();
          onEdit(preset.id, name, artwork.id);
        }}>
          <div className="edit-header">
            <h3>{artwork && <img src={artwork.cover} alt="" />}Edit mix</h3>
            <button type="button" className="mix-del" aria-label={`Delete mix ${preset.name}`}
              onClick={() => {
                dialog.current?.close();
                onDelete(preset.id);
                requestAnimationFrame(() => {
                  const heading = document.getElementById('saved-title') ?? document.getElementById('scene-heading');
                  heading?.focus({ preventScroll: true });
                });
              }}>
              <Trash2 size={16} aria-hidden="true" /> Delete
            </button>
          </div>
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
