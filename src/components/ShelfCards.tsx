import { memo, useRef, useState } from 'react';
import { AudioLines, Check, Heart, Mountain, Pause, Pencil, Play, Trash2 } from 'lucide-react';
import type { Preset } from '../types';
import { artworkFor, SCENES, presetSoundIds, type Scene } from '../lib/scenes';
import { SceneCard } from './Landscape';
import './ShelfCards.css';

const layerCount = (n: number) => `${n} layer${n === 1 ? '' : 's'}`;
const samples = ['rainfall', 'night-train', 'desert-moon'].map(slug => artworkFor('builtin-' + slug));

interface MixActions {
  onPlay: (preset: Preset) => void;
  onEdit: (id: string, name: string, artworkId: string) => void;
  onDelete: (id: string) => void;
  isPlaying: boolean;
}

interface CollectionProps extends MixActions {
  favorites: string[];
  presets: Preset[];
  currentId: string | null;
  visiting: boolean;
  onFavorite: (id: string) => void;
  navigate: (destination: 'Scenes' | 'Sounds') => void;
}

export function SavedCollection({
  favorites, presets, currentId, visiting, onFavorite, navigate, ...actions
}: CollectionProps) {
  const scenes = SCENES.filter(scene => favorites.includes(scene.preset.id));
  const empty = !scenes.length && !presets.length;
  if (!visiting && empty) return null;
  const mixButton = (
    <button type="button" className="build-mix" onClick={() => navigate('Sounds')}>
      <AudioLines size={18} aria-hidden="true" /> Mix sounds
    </button>
  );

  return (
    <section id="Saved" className={`section collection${visiting ? ' visiting' : ''}`} aria-labelledby="saved-title">
      <div className="section-head">
        <h2 id="saved-title" className="section-title">Saved</h2>
        {!empty && mixButton}
      </div>
      {empty && (
        <div className="empty-saved">
          <div className="saved-prints" aria-hidden="true">
            {samples.map(scene => <img key={scene.preset.id} src={scene.thumbnail} draggable={false} alt="" />)}
            <Heart size={21} fill="currentColor" />
          </div>
          <h3>Keep your <em>favourites</em> close</h3>
          <p>Tap the heart on a scene or save a mix to find it here.</p>
          <div className="saved-actions">
            <button type="button" onClick={() => navigate('Scenes')}><Mountain size={18} aria-hidden="true" /> Explore scenes</button>
            {mixButton}
          </div>
        </div>
      )}
      {presets.length > 0 && (
        <>
          <h3 className="saved-heading" id="saved-mixes">Your mixes <span>{presets.length}</span></h3>
          <div className="mix-list" role="list" aria-labelledby="saved-mixes">
            {presets.map(preset => (
              <MixCard key={preset.id} preset={preset} current={currentId === preset.id} {...actions} />
            ))}
          </div>
        </>
      )}
      {scenes.length > 0 && (
        <>
          <h3 className="saved-heading" id="saved-scenes">Scenes <span>{scenes.length}</span></h3>
          <div className="mix-row scene-row expanded" role="list" aria-labelledby="saved-scenes">
            {scenes.map(scene => (
              <SceneCard key={scene.preset.id} scene={scene} current={currentId === scene.preset.id}
                playing={actions.isPlaying} onPlay={actions.onPlay} onFavorite={onFavorite} saved />
            ))}
          </div>
        </>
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
  const [artwork, setArtwork] = useState<Scene | null>(null);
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
          onEdit(preset.id, name, artwork.preset.id);
        }}>
          <h3>{artwork && <img src={artwork.cover} alt="" />}Edit mix</h3>
          <label>
            Mix name
            <input ref={input} value={draft} type="text" dir="auto" maxLength={40}
              autoCorrect="off" spellCheck={false} enterKeyHint="done" autoComplete="off"
              onChange={e => setDraft(e.target.value)} />
          </label>
          {artwork && <>
            <p className="cover-label">Cover <span>{artwork.preset.name}</span></p>
            <div className="mix-covers" role="group" aria-label="Cover artwork">
              {SCENES.map(scene => (
                <button key={scene.preset.id} type="button" aria-label={scene.preset.name}
                  title={scene.preset.name} aria-pressed={scene === artwork} onClick={() => setArtwork(scene)}>
                  <img className="scene-cover" src={scene.thumbnail} alt="" />
                  {scene === artwork && <Check size={18} strokeWidth={3} aria-hidden="true" />}
                </button>
              ))}
            </div>
          </>}
          <div className="edit-actions">
            <button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
            <button type="submit" disabled={!canSave}>Save changes</button>
          </div>
        </form>
      </dialog>
    </div>
  );
});
