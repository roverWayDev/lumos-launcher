import { useEffect, useState } from 'react';
import { api, type Snapshot } from './api';
import { useI18n } from './i18n';
import { Icon } from './icons';
import { AsciiScene } from './ui/ascii/AsciiScene';

type World = { folder: string; valid: boolean; iconDataUrl?: string | null };
type WorldBackup = { archive: string; world: string; size: number; modified: number; valid: boolean };

export function WorldsPanel({
  id,
  canQuickPlay,
  onPlayWorld,
  notify,
}: {
  id: string;
  canQuickPlay?: boolean;
  onPlayWorld?: (worldFolder: string) => void;
  notify: (s: string, e?: boolean) => void;
}) {
  const { lang, t } = useI18n();
  const [worlds, setWorlds] = useState<World[]>([]);
  const [backups, setBackups] = useState<WorldBackup[]>([]);
  const [pending, setPending] = useState('');
  const [autoBackup, setAutoBackup] = useState(false);
  const [confirm, setConfirm] = useState<WorldBackup | null>(null);
  const [showBackups, setShowBackups] = useState(false);

  const load = async () => {
    const [worldList, backupList] = await Promise.all([
      api<World[]>('list_worlds', { id }),
      api<WorldBackup[]>('list_world_backups', { id }),
    ]);
    setWorlds(worldList);
    setBackups(backupList);
  };

  useEffect(() => {
    let active = true;
    void load().catch((e) => notify(String(e), true));
    void api<Snapshot>('snapshot')
      .then((data) => {
        if (active) setAutoBackup(data.settings[`autoWorldBackup:${id}`] === 'on');
      })
      .catch((e) => notify(String(e), true));
    return () => {
      active = false;
    };
  }, [id]);

  const run = async (label: string, work: () => Promise<void>) => {
    setPending(label);
    try {
      await work();
    } catch (e) {
      notify(String(e), true);
    } finally {
      setPending('');
    }
  };

  return (
    <section className="worlds-panel">
      <div className="section-heading">
        <div>
          <h2>{t('Миры этой сборки', 'Instance worlds')}</h2>
          <span>{worlds.length}</span>
        </div>
        <button
          className="button primary"
          disabled={!!pending}
          onClick={() =>
            void run('import', async () => {
              const name = await api<string | null>('import_world', { id });
              if (name) {
                notify(t(`Карта «${name}» импортирована`, `World "${name}" imported`));
                await load();
              }
            })
          }
        >
          <Icon name="download" size={17} />
          {pending === 'import' ? t('Импортируем…', 'Importing…') : t('Импорт карты ZIP', 'Import world ZIP')}
        </button>
      </div>
      <p className="muted">
        {t(
          'Карту из ZIP можно добавить в отдельную папку мира. Для Minecraft 1.20+ доступен быстрый вход прямо в мир.',
          'Import a zipped map cleanly into its own world folder. Minecraft 1.20+ supports direct Quick Play launch.'
        )}
      </p>
      <label className="checkbox-field">
        <input
          type="checkbox"
          checked={autoBackup}
          disabled={!!pending}
          onChange={(e) => {
            const enabled = e.target.checked;
            void run('setting', async () => {
              await api('save_setting', { key: `autoWorldBackup:${id}`, value: enabled ? 'on' : 'off' });
              setAutoBackup(enabled);
            });
          }}
        />
        {t('Копировать миры после выхода из Minecraft', 'Automatically back up worlds after Minecraft exits')}
      </label>

      {worlds.length ? (
        <div className="world-grid">
          {worlds.map((w) => (
            <article className="world-card" key={w.folder}>
              {w.iconDataUrl ? (
                <img className="world-thumb" src={w.iconDataUrl} alt="" />
              ) : (
                <span className="world-icon">
                  <Icon name="instances" size={27} />
                </span>
              )}
              <div>
                <h3>{w.folder}</h3>
                <p>
                  {w.valid
                    ? t('Данные мира найдены (level.dat)', 'World data ready (level.dat)')
                    : t('level.dat не найден — проверьте содержимое', 'level.dat missing — check folder')}
                </p>
              </div>
              {onPlayWorld && w.valid && (
                <button
                  className="button primary"
                  disabled={!canQuickPlay || !!pending}
                  title={t('Запустить Minecraft сразу в этот мир (Quick Play, 1.20+)', 'Launch Minecraft directly into this world (1.20+)')}
                  onClick={() => onPlayWorld(w.folder)}
                >
                  <Icon name="play" size={16} />
                  {t('Играть', 'Play')}
                </button>
              )}
              <button
                className="button"
                onClick={() => void api('open_world', { id, name: w.folder }).catch((e) => notify(String(e), true))}
              >
                <Icon name="folder" size={17} />
                {t('Открыть', 'Open')}
              </button>
              <button
                className="button"
                disabled={!!pending || !w.valid}
                onClick={() =>
                  void run('backup', async () => {
                    const path = await api<string>('backup_world', { id, name: w.folder });
                    notify(t(`Копия мира сохранена: ${path}`, `World backup saved: ${path}`));
                    await load();
                  })
                }
              >
                {pending === 'backup' ? t('Копируем…', 'Backing up…') : t('Копия', 'Back up')}
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty">
          <div className="empty-ascii-art" aria-hidden="true">
            <AsciiScene scene="constellation" cols={34} rows={6} cell={7} />
          </div>
          <h3>{t('Первый мир ещё впереди', 'No worlds created yet')}</h3>
          <pre className="ascii-strip" aria-hidden="true">
            ✦ ─────── ✦ ─────── ✦
          </pre>
          <p>{t('Создайте его в Minecraft или импортируйте карту ZIP.', 'Create one inside Minecraft or import a world ZIP archive.')}</p>
        </div>
      )}

      {(pending === 'backup' || pending === 'restore' || pending === 'import') && (
        <button className="button" onClick={() => void api('cancel_task').catch((e) => notify(String(e), true))}>
          {t('Отменить операцию', 'Cancel operation')}
        </button>
      )}

      <section className="world-backups">
        <div className="section-heading">
          <div>
            <h2>{t('Резервные копии', 'Backups')}</h2>
            <span>{backups.length}</span>
          </div>
          <button className="button" aria-expanded={showBackups} onClick={() => setShowBackups((v) => !v)}>
            {showBackups ? t('Скрыть копии', 'Hide backups') : t('Показать копии', 'Show backups')}
          </button>
        </div>
        <p className="muted">
          {t(
            'Восстановление создаёт новый мир и не перезаписывает существующие файлы.',
            'Restoring creates a new world copy without overwriting existing saves.'
          )}
        </p>
        {showBackups &&
          (backups.length ? (
            <div className="world-backup-list">
              {backups.map((backup) => (
                <article key={backup.archive}>
                  <div>
                    <strong>{backup.world}</strong>
                    <small>
                      {backup.modified
                        ? new Date(backup.modified * 1000).toLocaleString(lang === 'en' ? 'en-US' : 'ru-RU')
                        : t('Дата неизвестна', 'Unknown date')}{' '}
                      · {(backup.size / 1048576).toFixed(1)} {t('МБ', 'MB')}
                    </small>
                  </div>
                  <button
                    className="button"
                    disabled={!!pending || !backup.valid}
                    title={backup.valid ? undefined : t('Архив повреждён или не содержит мир', 'Archive is corrupted')}
                    onClick={() => setConfirm(backup)}
                  >
                    {t('Восстановить копию', 'Restore backup')}
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <p className="muted">
              {t('Копий для этой сборки пока нет. Создайте первую рядом с нужным миром.', 'No backups yet. Create one next to any world.')}
            </p>
          ))}
        {confirm && (
          <div className="inline-confirm" role="group" aria-label={t('Подтверждение восстановления мира', 'Confirm world restore')}>
            <p>
              {t(
                `Восстановить «${confirm.world}» в новую папку? Существующий мир не изменится.`,
                `Restore "${confirm.world}" into a new folder? Your existing world stays intact.`
              )}
            </p>
            <button className="button" disabled={!!pending} onClick={() => setConfirm(null)}>
              {t('Отмена', 'Cancel')}
            </button>
            <button
              className="button primary"
              disabled={!!pending}
              onClick={() => {
                const backup = confirm;
                setConfirm(null);
                void run('restore', async () => {
                  const name = await api<string>('restore_world_backup', { id, archive: backup.archive });
                  notify(t(`Мир восстановлен в новую папку «${name}»`, `World restored into new folder "${name}"`));
                  await load();
                });
              }}
            >
              {t('Восстановить в новую папку', 'Restore into new folder')}
            </button>
          </div>
        )}
      </section>
    </section>
  );
}
