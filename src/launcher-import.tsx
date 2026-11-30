import { useEffect, useState } from 'react';
import { api, type Instance } from './api';
import { useI18n } from './i18n';
import { Icon } from './icons';

type Found = {
  launcher: string;
  name: string;
  path: string;
  game: string;
  loader: string;
  loaderVersion: string | null;
  hasMods: boolean;
  hasSaves?: boolean;
  hasResourcepacks?: boolean;
  hasShaderpacks?: boolean;
  hasScreenshots?: boolean;
  modsCount?: number;
  worldsCount?: number;
  sizeMb?: number;
};

type CopyOptions = {
  includeMods: boolean;
  includeConfigs: boolean;
  includeResourcepacks: boolean;
  includeShaderpacks: boolean;
  includeSaves: boolean;
  includeScreenshots: boolean;
};

const DEFAULT_COPY: CopyOptions = {
  includeMods: true,
  includeConfigs: true,
  includeResourcepacks: true,
  includeShaderpacks: true,
  includeSaves: true,
  includeScreenshots: true,
};

export function LauncherImport({
  notify,
  onImported,
  onOpenLink,
  initialCustomRoot = '',
  initialTab = 'launchers',
}: {
  notify: (m: string, e?: boolean) => void;
  onImported: (i: Instance, autoInstall?: boolean) => void | Promise<void>;
  onOpenLink?: (rawLink?: string) => void;
  initialCustomRoot?: string;
  initialTab?: 'launchers' | 'archive' | 'link';
}) {
  const { t } = useI18n();
  const [tab, setTab] = useState<'launchers' | 'archive' | 'link'>(initialTab);
  const [found, setFound] = useState<Found[] | null>(null);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [customRoot, setCustomRoot] = useState(initialCustomRoot);
  const [names, setNames] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [copyOpts, setCopyOpts] = useState<CopyOptions>(DEFAULT_COPY);
  const [autoInstall, setAutoInstall] = useState(true);
  const [linkText, setLinkText] = useState('');

  const scan = async (overrideRoot?: string) => {
    setScanning(true);
    setError('');
    try {
      const targetRoot = overrideRoot !== undefined ? overrideRoot : customRoot;
      const result = await api<{ instances: Found[] }>('scan_launchers', {
        customRoot: targetRoot.trim() || null,
      });
      setFound(result.instances);
      setNames((prev) => {
        const next = { ...prev };
        for (const item of result.instances) {
          if (!next[item.path]) next[item.path] = item.name;
        }
        return next;
      });
    } catch (e) {
      setError(String(e));
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    if (tab === 'launchers') {
      void scan(initialCustomRoot || '');
    }
  }, []);

  const pickScanRoot = async () => {
    setError('');
    try {
      const res = await api<{ root: string; instances: Found[] } | null>('pick_scan_folder');
      if (res) {
        setCustomRoot(res.root);
        setFound(res.instances);
        setNames((prev) => {
          const next = { ...prev };
          for (const item of res.instances) {
            if (!next[item.path]) next[item.path] = item.name;
          }
          return next;
        });
      }
    } catch (e) {
      setError(String(e));
    }
  };

  const importOne = async (entry: Found) => {
    setBusy(entry.path);
    setError('');
    try {
      const customName = names[entry.path]?.trim() || null;
      const instance = await api<Instance>('import_launcher_instance', {
        path: entry.path,
        name: customName,
        options: copyOpts,
      });
      notify(t(`Сборка «${instance.name}» перенесена`, `Imported "${instance.name}"`));
      await onImported(instance, autoInstall);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy('');
    }
  };

  const selectedEntries = (found || []).filter((e) => selected[e.path]);

  const importSelected = async () => {
    if (!selectedEntries.length) return;
    setBusy('batch');
    setError('');
    let last: Instance | null = null;
    let count = 0;
    try {
      for (const entry of selectedEntries) {
        const customName = names[entry.path]?.trim() || null;
        last = await api<Instance>('import_launcher_instance', {
          path: entry.path,
          name: customName,
          options: copyOpts,
        });
        count += 1;
      }
      if (last) {
        notify(
          t(
            `Перенесено сборок: ${count}`,
            `Imported ${count} instance${count === 1 ? '' : 's'}`
          )
        );
        await onImported(last, false);
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy('');
    }
  };

  const pickSingleFolder = async () => {
    setBusy('pick');
    setError('');
    try {
      const instance = await api<Instance | null>('pick_launcher_folder');
      if (instance) {
        notify(t(`Сборка «${instance.name}» перенесена`, `Imported "${instance.name}"`));
        await onImported(instance, autoInstall);
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy('');
    }
  };

  const pickArchiveFile = async () => {
    setBusy('archive');
    setError('');
    try {
      const instance = await api<Instance | null>('import_instance');
      if (instance) {
        notify(t(`Сборка «${instance.name}» импортирована`, `Imported "${instance.name}"`));
        await onImported(instance, autoInstall);
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy('');
    }
  };

  const toggleOpt = (key: keyof CopyOptions) =>
    setCopyOpts((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <section className="launcher-import">
      <div className="account-mode compact-tabs import-hub-tabs" role="tablist" aria-label={t('Способ переноса', 'Import method')}>
        <button type="button" role="tab" aria-selected={tab === 'launchers'} aria-pressed={tab === 'launchers'} onClick={() => setTab('launchers')}>
          <Icon name="instances" size={16} />
          {t('Из других лаунчеров', 'From Launchers')}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'archive'} aria-pressed={tab === 'archive'} onClick={() => setTab('archive')}>
          <Icon name="download" size={16} />
          {t('Файл .mrpack / .zip', '.mrpack / .zip File')}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'link'} aria-pressed={tab === 'link'} onClick={() => setTab('link')}>
          <Icon name="external" size={16} />
          {t('По ссылке lumos://', 'From lumos:// Link')}
        </button>
      </div>

      {tab === 'launchers' && (
        <>
          <div className="launcher-import-heading">
            <div>
              <p className="muted">
                {t(
                  'Находит сборки в Prism, MultiMC, PolyMC, CurseForge, Modrinth App, ATLauncher, GDLauncher, XMCL, TLauncher, SKlauncher и .minecraft. Исходные файлы остаются нетронутыми.',
                  'Scans Prism, MultiMC, PolyMC, CurseForge, Modrinth App, ATLauncher, GDLauncher, XMCL, TLauncher, SKlauncher, and .minecraft without modifying originals.'
                )}
              </p>
            </div>
          </div>

          <div className="launcher-scan-bar">
            <input
              aria-label={t('Путь к папке лаунчера', 'Custom launcher root path')}
              placeholder={t('Автопоиск или вставьте путь к instances / .minecraft…', 'Auto-scan all or paste path to instances / .minecraft…')}
              value={customRoot}
              onChange={(e) => setCustomRoot(e.target.value)}
            />
            {customRoot && (
              <button
                type="button"
                className="button"
                onClick={() => {
                  setCustomRoot('');
                  void scan('');
                }}
              >
                {t('Авто', 'Auto')}
              </button>
            )}
            <button type="button" className="button primary" disabled={scanning || !!busy} onClick={() => void scan()}>
              <Icon name="search" size={16} />
              {scanning ? t('Сканируем…', 'Scanning…') : t('Найти', 'Scan')}
            </button>
            <button type="button" className="button" disabled={scanning || !!busy} onClick={() => void pickScanRoot()}>
              <Icon name="folder" size={16} />
              {t('Папка лаунчера…', 'Launcher folder…')}
            </button>
            <button type="button" className="button" disabled={!!busy} onClick={() => void pickSingleFolder()}>
              <Icon name="plus" size={16} />
              {busy === 'pick' ? t('Переносим…', 'Importing…') : t('Одна папка сборки', 'Single instance dir')}
            </button>
          </div>

          <div className="import-copy-options" aria-label={t('Что переносить', 'What to copy')}>
            <span className="import-opts-title">{t('Что копировать:', 'Include:')}</span>
            {(
              [
                ['includeMods', t('Моды', 'Mods')],
                ['includeConfigs', t('Конфиги и настройки', 'Configs & options')],
                ['includeSaves', t('Миры', 'Worlds')],
                ['includeResourcepacks', t('Ресурспаки', 'Resource packs')],
                ['includeShaderpacks', t('Шейдеры', 'Shaders')],
                ['includeScreenshots', t('Скриншоты', 'Screenshots')],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className={`import-opt-chip ${copyOpts[k] ? 'on' : ''}`}>
                <input type="checkbox" checked={copyOpts[k]} onChange={() => toggleOpt(k)} />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <label className="checkbox-field import-autoinstall">
            <input type="checkbox" checked={autoInstall} onChange={(e) => setAutoInstall(e.target.checked)} />
            {t(
              'Сразу установить чистый клиент и загрузчик после переноса',
              'Automatically install game client & loader right after import'
            )}
          </label>

          {error && (
            <p className="inline-error" role="alert">
              {error}
            </p>
          )}

          {found &&
            (found.length ? (
              <>
                <div className="launcher-import-list">
                  {found.map((entry) => {
                    const mods = entry.modsCount ?? 0;
                    const worlds = entry.worldsCount ?? 0;
                    const size = entry.sizeMb ?? 0;
                    const checked = Boolean(selected[entry.path]);
                    return (
                      <div className={`launcher-import-row ${checked ? 'is-selected' : ''}`} key={entry.path}>
                        <label className="import-row-check">
                          <input
                            type="checkbox"
                            aria-label={entry.name}
                            checked={checked}
                            onChange={(e) =>
                              setSelected((prev) => ({ ...prev, [entry.path]: e.target.checked }))
                            }
                          />
                        </label>
                        <div className="import-row-main">
                          <div className="import-row-top">
                            <input
                              className="import-rename-input"
                              aria-label={t('Название при переносе', 'Name after import')}
                              maxLength={80}
                              value={names[entry.path] ?? entry.name}
                              onChange={(e) =>
                                setNames((prev) => ({ ...prev, [entry.path]: e.target.value }))
                              }
                            />
                            <span className="import-launcher-pill">{entry.launcher}</span>
                          </div>
                          <small>
                            {entry.loader} · Minecraft {entry.game}
                            {mods > 0 ? ` · ${mods} ${t('модов', 'mods')}` : ''}
                            {worlds > 0 ? ` · ${worlds} ${t('мир.', 'worlds')}` : ''}
                            {size > 0 ? ` · ~${size >= 1024 ? `${(size / 1024).toFixed(1)} ГБ` : `${size} МБ`}` : ''}
                          </small>
                          <span className="launcher-import-path" title={entry.path}>
                            {entry.path}
                          </span>
                        </div>
                        <button className="button primary" disabled={!!busy} onClick={() => void importOne(entry)}>
                          {busy === entry.path ? t('Переносим…', 'Importing…') : t('Перенести', 'Import')}
                        </button>
                      </div>
                    );
                  })}
                </div>
                {selectedEntries.length > 0 && (
                  <div className="import-batch-bar">
                    <span>
                      {t(`Выбрано сборок: ${selectedEntries.length}`, `Selected: ${selectedEntries.length}`)}
                    </span>
                    <button type="button" className="button primary" disabled={!!busy} onClick={() => void importSelected()}>
                      <Icon name="download" size={16} />
                      {busy === 'batch'
                        ? t('Переносим…', 'Importing…')
                        : t(`Перенести выбранные (${selectedEntries.length})`, `Import selected (${selectedEntries.length})`)}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <p className="muted">
                {t(
                  'Сборки не найдены автоматически. Нажмите «Папка лаунчера…» или вставьте путь к Prism, CurseForge, Modrinth App или .minecraft.',
                  'No instances detected here. Click "Launcher folder…" or paste the path to Prism, CurseForge, Modrinth App, or .minecraft.'
                )}
              </p>
            ))}
        </>
      )}

      {tab === 'archive' && (
        <div className="import-archive-pane">
          <div className="import-drop-card">
            <Icon name="download" size={28} />
            <strong>{t('Перетащите файл сюда или выберите архив', 'Drop a pack file onto Lumos or browse')}</strong>
            <p className="muted">
              {t(
                'Поддерживаются Modrinth (.mrpack), архивы Lumos (.lumos.zip) и CurseForge (.zip с manifest.json). Для CurseForge .zip с автозагрузкой модов нужен бесплатный API-ключ в разделе Каталог → CurseForge.',
                'Supports Modrinth (.mrpack), Lumos (.lumos.zip), and CurseForge (.zip with manifest.json). CurseForge zips auto-download mods when an API key is connected.'
              )}
            </p>
            <label className="checkbox-field">
              <input type="checkbox" checked={autoInstall} onChange={(e) => setAutoInstall(e.target.checked)} />
              {t('Сразу установить клиент и загрузчик после импорта', 'Install game & loader right after import')}
            </label>
            <button type="button" className="button primary" disabled={!!busy} onClick={() => void pickArchiveFile()}>
              <Icon name="folder" size={17} />
              {busy === 'archive' ? t('Импортируем…', 'Importing…') : t('Выбрать файл (.mrpack / .zip)', 'Choose .mrpack / .zip file')}
            </button>
          </div>
          {error && (
            <p className="inline-error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}

      {tab === 'link' && (
        <div className="import-archive-pane">
          <p className="muted">
            {t(
              'Вставьте ссылку формата lumos://pack/…, полученную от друга или из команды «Поделиться».',
              'Paste a lumos://pack/… share link from a friend.'
            )}
          </p>
          <div className="launcher-scan-bar">
            <input
              placeholder="lumos://pack/..."
              value={linkText}
              onChange={(e) => setLinkText(e.target.value)}
            />
            <button
              type="button"
              className="button primary"
              onClick={() => onOpenLink?.(linkText.trim())}
            >
              <Icon name="external" size={16} />
              {t('Открыть и проверить', 'Preview & Import')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
