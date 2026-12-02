import { useEffect, useState } from 'react';
import { api, type Instance, type Version } from './api';
import { tr, type Lang } from './i18n';
import { Icon } from './icons';
import { Emblem, InstanceIconPicker } from './instance-icons';

export type CreateSubmitPayload = {
  name: string;
  version: string;
  loader: string;
  icon: string;
  loaderVersion: string;
  modPreset: string;
  extraMods: string[];
  memoryMb: string;
  jvmPreset: string;
  autoWorldBackup: boolean;
  copyOptionsFrom?: string;
  installNow: boolean;
};

const QUICK_VERSIONS = ['1.21.4', '1.21.1', '1.20.1', '1.19.2', '1.16.5', '1.12.2'];

const EXTRA_MOD_CHIPS = [
  { slug: 'mcwifipnp', labelRu: 'LAN Plug-n-Play (без VPN)', labelEn: 'LAN Plug-n-Play (UPnP)' },
  { slug: 'e4all', labelRu: 'e4all (мир без лицензии)', labelEn: 'e4all (Offline LAN share)' },
  { slug: 'simple-voice-chat', labelRu: 'Голосовой чат', labelEn: 'Voice Chat' },
  { slug: 'xaeros-minimap', labelRu: 'Миникарта Xaero', labelEn: 'Xaero Minimap' },
  { slug: 'jei', labelRu: 'JEI рецепты', labelEn: 'JEI Recipes' },
  { slug: 'zoomify', labelRu: 'Зум Zoomify', labelEn: 'Zoomify' },
  { slug: 'modmenu', labelRu: 'Mod Menu', labelEn: 'Mod Menu' },
  { slug: 'jade', labelRu: 'Jade (подсказки)', labelEn: 'Jade HUD' },
  { slug: 'appleskin', labelRu: 'AppleSkin', labelEn: 'AppleSkin' },
];

export function CreateStudio({
  lang = 'ru',
  presetName,
  presetLoader,
  presetIcon,
  versions,
  loading,
  cached,
  error,
  reload,
  instances,
  onClose,
  onOpenImport,
  onDuplicate,
  onCreate,
}: {
  lang?: Lang;
  presetName?: string;
  presetLoader?: string;
  presetIcon?: string;
  versions: Version[];
  loading: boolean;
  cached: boolean;
  error: string;
  reload: () => Promise<void>;
  instances: Instance[];
  onClose: () => void;
  onOpenImport: () => void;
  onDuplicate: (sourceId: string, newName: string) => Promise<void>;
  onCreate: (payload: CreateSubmitPayload) => Promise<void>;
}) {
  const t = (ru: string, en: string) => tr(lang, ru, en);
  const latestRelease = versions.find((v) => v.type === 'release')?.id || '1.21.4';
  const [mode, setMode] = useState<'templates' | 'custom' | 'clone'>('templates');
  const [name, setName] = useState(presetName || '');
  const [version, setVersion] = useState('');
  const [loader, setLoader] = useState(presetLoader || 'fabric');
  const [type, setType] = useState('release');
  const [filter, setFilter] = useState('');
  const [modPreset, setModPreset] = useState('maxfps');
  const [template, setTemplate] = useState('fps-latest');
  const [extraMods, setExtraMods] = useState<string[]>([]);
  const [icon, setIcon] = useState(presetIcon || 'auto');
  const [memoryMb, setMemoryMb] = useState('');
  const [jvmPreset, setJvmPreset] = useState('default');
  const [autoWorldBackup, setAutoWorldBackup] = useState(true);
  const [copyOptionsFrom, setCopyOptionsFrom] = useState('');
  const [cloneId, setCloneId] = useState(instances[0]?.id || '');
  const [cloneWithFiles, setCloneWithFiles] = useState(true);
  const [chosenLoader, setChosenLoader] = useState('');
  const [loaderVersions, setLoaderVersions] = useState<string[]>([]);
  const [loaderLoading, setLoaderLoading] = useState(false);
  const [loaderError, setLoaderError] = useState('');
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState('');

  const list = versions.filter(
    (v) => (type === 'all' || v.type === type) && v.id.toLowerCase().includes(filter.toLowerCase())
  );
  const selected = list.some((v) => v.id === version) ? version : list[0]?.id || '';

  const applyQuickTemplate = (
    id: string,
    tplName: string,
    tplVer: string,
    tplLoader: string,
    tplPreset: string,
    tplIcon: string,
    tplExtras: string[] = []
  ) => {
    setTemplate(id);
    setName(tplName);
    setType('release');
    setFilter('');
    const targetVer = tplVer === 'latest' ? latestRelease : tplVer;
    if (targetVer && versions.some((v) => v.id === targetVer)) setVersion(targetVer);
    else if (!tplVer) setVersion('');
    setLoader(tplLoader);
    setModPreset(tplPreset);
    setIcon(tplIcon);
    setExtraMods(tplExtras);
  };

  useEffect(() => {
    setChosenLoader('');
    if (!selected || loader === 'vanilla') {
      setLoaderError('');
      setLoaderVersions([]);
      return;
    }
    let active = true;
    setLoaderLoading(true);
    setLoaderError('');
    void api<string[]>('loader_versions', { version: selected, loader })
      .then((v) => {
        if (active) {
          setLoaderVersions(v);
          if (!v.length) {
            setLoaderError(t('Нет совместимого загрузчика для этой версии Minecraft', 'No compatible loader for this version'));
          }
        }
      })
      .catch((e) => {
        if (active) setLoaderError(String(e));
      })
      .finally(() => {
        if (active) setLoaderLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selected, loader]);

  const toggleExtraMod = (slug: string) => {
    setExtraMods((prev) => (prev.includes(slug) ? prev.filter((x) => x !== slug) : [...prev, slug]));
    if (loader === 'vanilla') setLoader('fabric');
  };

  const submitCreate = async (installNow: boolean) => {
    setSaving(true);
    setLocalError('');
    try {
      if (mode === 'clone' && cloneWithFiles && cloneId) {
        await onDuplicate(cloneId, name.trim());
        return;
      }
      if (mode === 'clone' && cloneId) {
        const src = instances.find((i) => i.id === cloneId);
        if (src) {
          await onCreate({
            name: name.trim() || `${src.name} v2`,
            version: src.version,
            loader: src.loader,
            icon,
            loaderVersion: '',
            modPreset: 'none',
            extraMods: [],
            memoryMb,
            jvmPreset,
            autoWorldBackup,
            installNow,
          });
          return;
        }
      }
      await onCreate({
        name: name.trim() || `Minecraft ${selected}`,
        version: selected,
        loader,
        icon,
        loaderVersion: chosenLoader || loaderVersions.find((v) => !v.includes('beta')) || loaderVersions[0] || '',
        modPreset,
        extraMods,
        memoryMb,
        jvmPreset,
        autoWorldBackup,
        copyOptionsFrom: copyOptionsFrom || undefined,
        installNow,
      });
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const quickVersionPills = Array.from(
    new Set([latestRelease, ...QUICK_VERSIONS.filter((q) => versions.some((v) => v.id === q))])
  );

  return (
    <form
      className="create-form create-studio"
      onSubmit={(e) => {
        e.preventDefault();
        void submitCreate(false);
      }}
    >
      <div className="create-mode-bar">
        <div className="account-mode compact-tabs" role="tablist" aria-label={t('Режим создания', 'Creation mode')}>
          <button type="button" role="tab" aria-selected={mode === 'templates'} aria-pressed={mode === 'templates'} onClick={() => setMode('templates')}>
            <Icon name="spark" size={15} />
            {t('Шаблоны', 'Templates')}
          </button>
          <button type="button" role="tab" aria-selected={mode === 'custom'} aria-pressed={mode === 'custom'} onClick={() => setMode('custom')}>
            <Icon name="settings" size={15} />
            {t('Конструктор', 'Custom')}
          </button>
          {instances.length > 0 && (
            <button type="button" role="tab" aria-selected={mode === 'clone'} aria-pressed={mode === 'clone'} onClick={() => setMode('clone')}>
              <Icon name="instances" size={15} />
              {t('Клонировать', 'Clone')}
            </button>
          )}
        </div>
        <button type="button" className="text-button" onClick={onOpenImport}>
          <Icon name="download" size={14} /> {t('Перенести из лаунчера / .mrpack', 'Import from launcher / .mrpack')}
        </button>
      </div>

      {mode === 'clone' ? (
        <div className="create-clone-pane">
          <label className="field">
            {t('Какую сборку взять за основу', 'Source instance')}
            <select
              value={cloneId}
              onChange={(e) => {
                setCloneId(e.target.value);
                const src = instances.find((i) => i.id === e.target.value);
                if (src && !name) setName(`${src.name} — копия`);
              }}
            >
              {instances.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} · {i.loader} · Minecraft {i.version}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            {t('Название новой сборки', 'New instance name')}
            <input
              maxLength={80}
              placeholder={t('Например, Выживание — тест модов', 'e.g., Survival Copy')}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={cloneWithFiles}
              onChange={(e) => setCloneWithFiles(e.target.checked)}
            />
            {t(
              'Скопировать моды, конфиги и миры (снимите галочку для чистой основы той же версии)',
              'Copy mods, configs, and worlds (uncheck for a clean instance with same version & loader)'
            )}
          </label>
        </div>
      ) : (
        <>
          {mode === 'templates' && (
            <div className="starter-templates" role="group" aria-label={t('Стартовые шаблоны', 'Starter templates')}>
              {(
                [
                  ['fps-latest', t('⚡ Lumos FPS+ Ultra', '⚡ Lumos FPS+ Ultra'), '1.21.4', 'fabric', 'maxfps', 'bolt', t('Fabric 1.21.4 · Sodium, Lithium, ModernFix, MoreCulling, Dynamic FPS, Clumps и др.', 'Fabric 1.21.4 · Sodium, Lithium, ModernFix, MoreCulling, Dynamic FPS, Clumps & more'), []],
                  ['coop', t('🌐 Lumos Co-op & Voice', '🌐 Lumos Co-op & Voice'), '1.21.4', 'fabric', 'coop', 'globe', t('Fabric 1.21.4 · LAN без VPN (mcwifipnp + e4all) + Voice Chat + оптимизация FPS', 'Fabric 1.21.4 · Offline LAN (mcwifipnp + e4all) + Voice Chat + FPS stack'), []],
                  ['shaders', t('✨ Lumos Shaders Ultra', '✨ Lumos Shaders Ultra'), '1.21.4', 'fabric', 'shaders', 'prism', t('Fabric 1.21.4 · Iris + Sodium + ImmediatelyFast + MoreCulling + Dynamic FPS', 'Fabric 1.21.4 · Iris + Sodium + ImmediatelyFast + MoreCulling + Dynamic FPS'), []],
                  ['skins-120', t('🦉 1.20.1 + Lumos Skins', '🦉 1.20.1 + Lumos Skins'), '1.20.1', 'fabric', 'vanilla-plus', 'owl', t('Fabric · Нативные скины + Ванилла+ (Zoomify, Jade, AppleSkin, Continuity)', 'Fabric · Native Lumos Skins + Vanilla+ (Zoomify, Jade, AppleSkin, Continuity)'), []],
                  ['rpg-forge', t('⚔ Lumos Adventure & RPG', '⚔ Lumos Adventure & RPG'), '1.20.1', 'forge', 'rpg', 'compass', t('Forge · Embeddium, ModernFix, Xaero Карта + Миникарта, Jade, JEI, Clumps', 'Forge · Embeddium, ModernFix, Xaero Map + Minimap, Jade, JEI, Clumps'), []],
                  ['clean', t('🧱 Чистая Vanilla', '🧱 Clean Vanilla'), 'latest', 'vanilla', 'none', 'classic', t('Без модов, чистый последний релиз Mojang', 'Unmodded latest Mojang release'), []],
                ] as [string, string, string, string, string, string, string, string[]][]
              ).map(([id, title, ver, ldr, pr, ic, desc, extras]) => (
                <button
                  type="button"
                  key={id}
                  className={`starter-template-btn ${template === id ? 'selected' : ''}`}
                  onClick={() => applyQuickTemplate(id, title.replace(/^[^\s]+\s/, ''), ver, ldr, pr, ic, extras)}
                >
                  <strong>{title}</strong>
                  <small>{desc}</small>
                </button>
              ))}
            </div>
          )}

          <div className="create-studio-grid">
            <div className="create-studio-col">
              <div className="create-name">
                <span className="create-icon">
                  <Emblem variant={icon === 'auto' ? 'starfall' : icon} />
                </span>
                <label className="field">
                  {t('Название сборки', 'Instance name')}
                  <input
                    maxLength={80}
                    autoFocus
                    placeholder={t('Например, Мой уютный мир', 'e.g., Cozy Survival')}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
              </div>

              <details className="create-icon-options" open={mode === 'custom'}>
                <summary>{t('Выбрать значок сборки', 'Choose instance icon')}</summary>
                <InstanceIconPicker value={icon} onChange={setIcon} />
              </details>

              {quickVersionPills.length > 0 && (
                <div className="quick-version-pills" role="group" aria-label={t('Популярные версии', 'Popular versions')}>
                  {quickVersionPills.map((qv) => (
                    <button
                      type="button"
                      key={qv}
                      className={`pill-chip ${selected === qv ? 'selected' : ''}`}
                      onClick={() => {
                        setType('release');
                        setFilter('');
                        setVersion(qv);
                      }}
                    >
                      {qv === latestRelease ? `${qv} · ${t('новая', 'latest')}` : qv}
                    </button>
                  ))}
                </div>
              )}

              <div className="form-row">
                <label className="field">
                  {t('Канал версий', 'Release channel')}
                  <select
                    value={type}
                    onChange={(e) => {
                      setType(e.target.value);
                      setVersion('');
                    }}
                  >
                    <option value="release">{t('Релизы', 'Releases')}</option>
                    <option value="snapshot">{t('Снапшоты', 'Snapshots')}</option>
                    <option value="old_beta">{t('Старые бета', 'Old Beta')}</option>
                    <option value="old_alpha">{t('Старые альфа', 'Old Alpha')}</option>
                    <option value="all">{t('Все версии', 'All versions')}</option>
                  </select>
                </label>
                <label className="field">
                  {t('Поиск версии', 'Filter versions')}
                  <input
                    value={filter}
                    placeholder={t('Например, 1.20.1', 'e.g., 1.20.1')}
                    onChange={(e) => {
                      setFilter(e.target.value);
                      setVersion('');
                    }}
                  />
                </label>
              </div>

              <label className="field">
                Minecraft
                <select value={selected} onChange={(e) => setVersion(e.target.value)} disabled={!list.length}>
                  {list.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.id} — {new Date(v.releaseTime).toLocaleDateString(lang === 'en' ? 'en-US' : 'ru-RU')}
                    </option>
                  ))}
                  {!list.length && (
                    <option>{loading ? t('Получение списка…', 'Loading manifest…') : t('Нет версий', 'No versions')}</option>
                  )}
                </select>
              </label>

              <div className="version-refresh" role="status">
                <span>
                  {loading
                    ? t('Проверяем версии Mojang…', 'Fetching Mojang manifest…')
                    : error
                      ? t('Не удалось обновить список', 'Failed to refresh list')
                      : cached
                        ? t('Нет сети: показан кеш', 'Offline cache')
                        : t('Синхронизировано с Mojang', 'Synced with Mojang')}
                </span>
                <button type="button" className="text-button" disabled={loading} onClick={() => void reload()}>
                  {t('Обновить', 'Refresh')}
                </button>
              </div>
              {error && (
                <div className="inline-error">
                  {error}
                  <button type="button" className="text-button" onClick={() => void reload()}>
                    {t('Повторить', 'Retry')}
                  </button>
                </div>
              )}
            </div>

            <div className="create-studio-col">
              <label className="field">{t('Загрузчик модов', 'Mod Loader')}</label>
              <div className="loader-options">
                {['vanilla', 'fabric', 'quilt', 'forge', 'neoforge'].map((l) => (
                  <button
                    type="button"
                    key={l}
                    className={loader === l ? 'selected' : ''}
                    onClick={() => {
                      setLoader(l);
                      if (l === 'vanilla') {
                        setModPreset('none');
                        setExtraMods([]);
                      }
                    }}
                  >
                    <strong>{l === 'vanilla' ? 'Vanilla' : l === 'fabric' ? 'Fabric' : l === 'quilt' ? 'Quilt' : l === 'forge' ? 'Forge' : 'NeoForge'}</strong>
                  </button>
                ))}
              </div>

              <div className={`loader-status ${loaderError ? 'error' : ''}`}>
                {loaderLoading ? (
                  <>
                    <span className="spinner" />
                    {t('Проверяем совместимость…', 'Checking compatibility…')}
                  </>
                ) : loaderError ? (
                  <>
                    <Icon name="warning" size={15} />
                    {loaderError}
                  </>
                ) : loader !== 'vanilla' ? (
                  <>
                    <Icon name="check" size={15} />
                    {t(
                      `Версий загрузчика: ${loaderVersions.length}. По умолчанию: ${loaderVersions.find((v) => !v.includes('beta')) || loaderVersions[0]}`,
                      `${loaderVersions.length} loader builds. Selected: ${loaderVersions.find((v) => !v.includes('beta')) || loaderVersions[0]}`
                    )}
                  </>
                ) : null}
              </div>

              {loader !== 'vanilla' && loaderVersions.length > 0 && (
                <label className="field">
                  {t('Версия загрузчика', 'Loader version')}
                  <select
                    value={chosenLoader || loaderVersions.find((v) => !v.includes('beta')) || loaderVersions[0]}
                    onChange={(e) => setChosenLoader(e.target.value)}
                  >
                    {loaderVersions.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="field">{t('Базовый набор модов', 'Base mod preset')}</label>
              <div className="loader-options" role="group" aria-label={t('Набор модов', 'Mod preset')}>
                {[
                  ['none', t('Без модов', 'None')],
                  ['maxfps', t('FPS', 'FPS')],
                  ['shaders', t('Шейдеры', 'Shaders')],
                  ['vanilla-plus', t('Ванилла+', 'Vanilla+')],
                  ['coop', t('Кооп', 'Co-op')],
                  ['rpg', t('RPG', 'RPG')],
                ].map(([id, title]) => (
                  <button
                    type="button"
                    key={id}
                    className={modPreset === id ? 'selected' : ''}
                    onClick={() => {
                      setModPreset(id);
                      if (id !== 'none' && loader === 'vanilla') setLoader('fabric');
                    }}
                  >
                    <strong>{title}</strong>
                  </button>
                ))}
              </div>

              {loader !== 'vanilla' && (
                <div className="extra-mods-picker">
                  <span className="field-sublabel">{t('Докинуть полезные моды сразу:', 'Add extra companion mods:')}</span>
                  <div className="extra-mod-chips">
                    {EXTRA_MOD_CHIPS.map((m) => (
                      <button
                        type="button"
                        key={m.slug}
                        className={`pill-chip ${extraMods.includes(m.slug) ? 'selected' : ''}`}
                        onClick={() => toggleExtraMod(m.slug)}
                      >
                        {extraMods.includes(m.slug) ? '✓ ' : '+ '}
                        {lang === 'en' ? m.labelEn : m.labelRu}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <details className="create-runtime-quick" open={mode === 'custom'}>
                <summary>{t('Память ОЗУ и параметры запуска', 'RAM & JVM preset')}</summary>
                <div className="form-row">
                  <label className="field">
                    {t('Память для сборки', 'Instance RAM')}
                    <select value={memoryMb} onChange={(e) => setMemoryMb(e.target.value)}>
                      <option value="">{t('Автоподбор', 'Automatic')}</option>
                      <option value="2048">2 ГБ</option>
                      <option value="4096">4 ГБ</option>
                      <option value="6144">6 ГБ</option>
                      <option value="8192">8 ГБ</option>
                      <option value="12288">12 ГБ</option>
                    </select>
                  </label>
                  <label className="field">
                    {t('Профиль JVM', 'JVM profile')}
                    <select value={jvmPreset} onChange={(e) => setJvmPreset(e.target.value)}>
                      <option value="default">{t('Стандартный', 'Default')}</option>
                      <option value="aikar">Aikar (G1GC)</option>
                      <option value="zgc">ZGC</option>
                      <option value="shenandoah">Shenandoah</option>
                    </select>
                  </label>
                </div>
                {instances.length > 0 && (
                  <label className="field">
                    {t('Скопировать управление и графику (options.txt, Sodium)', 'Copy keybinds & graphics (options.txt, Sodium)')}
                    <select value={copyOptionsFrom} onChange={(e) => setCopyOptionsFrom(e.target.value)}>
                      <option value="">{t('Не копировать', 'Do not copy')}</option>
                      {instances.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} · {i.version} ({i.loader})
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="checkbox-field">
                  <input
                    type="checkbox"
                    checked={autoWorldBackup}
                    onChange={(e) => setAutoWorldBackup(e.target.checked)}
                  />
                  {t('Автобэкап миров перед запуском', 'Auto-backup worlds before launch')}
                </label>
              </details>
            </div>
          </div>
        </>
      )}

      {localError && (
        <div className="inline-error" role="alert">
          {localError}
        </div>
      )}

      <div className="modal-footer">
        <ButtonWrap onClick={onClose}>{t('Отмена', 'Cancel')}</ButtonWrap>
        {!(mode === 'clone' && cloneWithFiles) && (
          <ButtonWrap
            disabled={!selected || saving || loaderLoading || !!loaderError}
            onClick={() => void submitCreate(false)}
          >
            {saving ? t('Создаём…', 'Creating…') : t('Создать без установки', 'Create only')}
          </ButtonWrap>
        )}
        <button
          type="button"
          className="button primary"
          disabled={
            saving ||
            (mode === 'clone'
              ? !cloneId
              : !selected || loaderLoading || !!loaderError)
          }
          onClick={() => void submitCreate(true)}
        >
          <Icon name={mode === 'clone' && cloneWithFiles ? 'instances' : 'download'} size={17} />
          <span>
            {saving
              ? t('Подготавливаем…', 'Preparing…')
              : mode === 'clone' && cloneWithFiles
                ? t('Клонировать сборку', 'Clone instance')
                : t('Создать и установить игру', 'Create & Install')}
          </span>
        </button>
      </div>
    </form>
  );
}

function ButtonWrap({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button type="button" className="button" disabled={disabled} onClick={onClick}>
      <span>{children}</span>
    </button>
  );
}
