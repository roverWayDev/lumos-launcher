import { useEffect, useState } from 'react';
import { api } from './api';
import { useI18n } from './i18n';
import { Icon } from './icons';
import { CrashPanel } from './ui/crash-panel';
import { AsciiScene } from './ui/ascii/AsciiScene';

type Adaptive = {
  memoryMb: number;
  totalMb: number;
  availableMb: number;
  mods: number;
  renderDistance: number;
  warning: string | null;
  explanation: string;
  fps: string;
};
type Issue = { level: string; code: string; title: string; detail: string; fix?: string; project?: string; kind?: string };
type Audit = { issues: Issue[]; checked: number; limitations: string };
type BisectState = {
  active: string[];
  sidelined: string[];
  originallyEnabled: string[];
  step: number;
  culprit: string | null;
};

export function HealthPanel({
  id,
  onRepair,
  notify,
}: {
  id: string;
  onRepair: () => void;
  notify: (m: string, e?: boolean) => void;
}) {
  const { t } = useI18n();
  const [adaptive, setAdaptive] = useState<Adaptive | null>(null);
  const [audit, setAudit] = useState<Audit | null>(null);
  const [bisect, setBisect] = useState<BisectState | null>(null);
  const [pending, setPending] = useState('');
  const error = (e: unknown) => notify(String(e), true);

  useEffect(() => {
    void api<Adaptive>('adaptive_settings', { id }).then(setAdaptive).catch(error);
    void api<BisectState | null>('mod_bisect_status', { id }).then(setBisect).catch(() => {});
  }, [id]);

  const run = async (name: string, fn: () => Promise<unknown>) => {
    setPending(name);
    try {
      await fn();
    } catch (e) {
      error(e);
    } finally {
      setPending('');
    }
  };

  return (
    <div className="health-layout">
      <section className="health-card">
        <div className="health-title">
          <span>
            <img className="health-state-art" src="/art/states/memory.webp" alt="" />
          </span>
          <div>
            <h2>Lumos Adaptive</h2>
            <p>{t('Настройки под доступные ресурсы компьютера', 'Tuning matched to your system hardware')}</p>
          </div>
        </div>
        {adaptive ? (
          <>
            <div className="adaptive-stats">
              <div>
                <strong>
                  {(adaptive.memoryMb / 1024).toFixed(1)}
                  <small> {t('ГБ', 'GB')}</small>
                </strong>
                <span>{t('рекомендуемая память', 'recommended RAM')}</span>
              </div>
              <div>
                <strong>
                  {adaptive.renderDistance}
                  <small> {t('чанков', 'chunks')}</small>
                </strong>
                <span>{t('дальность прорисовки', 'render distance')}</span>
              </div>
              <div>
                <strong>{adaptive.mods}</strong>
                <span>{t('активных модов', 'active mods')}</span>
              </div>
            </div>
            <p className="muted">
              {t('Свободно', 'Free')} {(adaptive.availableMb / 1024).toFixed(1)} {t('из', 'of')} {(adaptive.totalMb / 1024).toFixed(1)}{' '}
              {t('ГБ', 'GB')}. {adaptive.explanation}
            </p>
            {adaptive.warning && <div className="inline-error">{adaptive.warning}</div>}
            <div className="health-actions">
              <button
                className="button primary"
                disabled={!!pending}
                onClick={() =>
                  void run('adaptive', async () => {
                    setAdaptive(await api<Adaptive>('apply_adaptive', { id }));
                    notify(
                      t(
                        'ОЗУ и дальность сохранены для этой сборки. Предыдущие настройки скопированы в backups.',
                        'RAM and render distance applied. Previous settings backed up.'
                      )
                    );
                  })
                }
              >
                <Icon name="check" size={17} />
                {pending === 'adaptive' ? t('Сохраняем…', 'Saving…') : t('Применить рекомендации', 'Apply recommendations')}
              </button>
              <button
                className="button"
                disabled={!!pending}
                onClick={() => void api<Adaptive>('adaptive_settings', { id }).then(setAdaptive).catch(error)}
              >
                <Icon name="refresh" size={17} />
                {t('Обновить', 'Refresh')}
              </button>
            </div>
            <div className="measurement-note">
              <Icon name="clock" size={16} />
              {adaptive.fps}
            </div>
          </>
        ) : (
          <p className="muted">{t('Определяем доступную память…', 'Detecting available RAM…')}</p>
        )}
      </section>

      <section className="health-card">
        <div className="health-title">
          <span>
            <img className="health-state-art" src="/art/states/verified.webp" alt="" />
          </span>
          <div>
            <h2>Lumos Check</h2>
            <p>{t('Целостность, метаданные и обязательные зависимости', 'Integrity, metadata, and required dependencies')}</p>
          </div>
        </div>
        <p className="muted">
          {t(
            'Проверяются файлы JAR, контрольные суммы установленных дополнений, загрузчик, дубликаты Fabric ID и зависимости из Modrinth.',
            'Checks JAR files, installed add-on hashes, mod loader integrity, duplicate Fabric IDs, and Modrinth dependencies.'
          )}
        </p>
        <div className="health-actions">
          <button
            className="button primary"
            disabled={!!pending}
            onClick={() => void run('audit', async () => setAudit(await api<Audit>('audit_instance', { id })))}
          >
            <Icon name="shield" size={17} />
            {pending === 'audit' ? t('Проверяем сборку…', 'Checking instance…') : t('Проверить сборку', 'Check instance')}
          </button>
          {pending === 'audit' && (
            <button className="button" onClick={() => void api('cancel_task')}>
              {t('Отменить проверку', 'Cancel check')}
            </button>
          )}
          <button className="button" disabled={!!pending} onClick={onRepair}>
            <Icon name="download" size={17} />
            {t('Восстановить игровые файлы', 'Repair game files')}
          </button>
        </div>
        {audit && (
          <>
            <div className={`audit-summary ${audit.issues.some((i) => i.level === 'error') ? 'attention' : ''}`}>
              <Icon name={audit.issues.length ? 'warning' : 'check'} size={20} />
              <div>
                <strong>
                  {audit.issues.length
                    ? t(`Найдено замечаний: ${audit.issues.length}`, `Issues found: ${audit.issues.length}`)
                    : t('Проверяемых ошибок не обнаружено', 'No verifiable errors detected')}
                </strong>
                <small>
                  {t('Проверено JAR:', 'JARs checked:')} {audit.checked}
                </small>
              </div>
            </div>
            <div className="audit-issues">
              {audit.issues.map((issue, n) => (
                <article key={n} className={`audit-issue ${issue.level}`}>
                  <Icon name={issue.level === 'unknown' ? 'clock' : 'warning'} size={17} />
                  <div>
                    <h3>{issue.title}</h3>
                    <p>{issue.detail}</p>
                    {issue.fix === 'install' && (
                      <button className="button" onClick={onRepair}>
                        {t('Установить игровые файлы', 'Install game files')}
                      </button>
                    )}
                    {issue.project && issue.kind && (
                      <button
                        className="button"
                        disabled={!!pending}
                        onClick={() =>
                          void run('fix', async () => {
                            await api('install_content', { id, project: issue.project, kind: issue.kind });
                            notify(t('Дополнение установлено. Повторите проверку сборки.', 'Add-on installed. Run the instance check again.'));
                            setAudit(await api<Audit>('audit_instance', { id }));
                          })
                        }
                      >
                        {t('Установить / восстановить дополнение', 'Install / repair add-on')}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
            <p className="form-hint">{audit.limitations}</p>
          </>
        )}
      </section>

      <section className="health-card bisect-card">
        <div className="health-title">
          <span className="bisect-ascii-badge" aria-hidden="true">
            <AsciiScene scene="constellation" cols={12} rows={5} cell={5} />
          </span>
          <div>
            <h2>{t('Поиск конфликтного мода (Бисекция)', 'Mod Bisection Finder')}</h2>
            <p>{t('Автоматически делит моды пополам, чтобы за 4–6 запусков найти виновника вылета', 'Binary-searches mods in halves to pinpoint crash culprits in steps')}</p>
          </div>
        </div>
        {!bisect ? (
          <>
            <p className="muted">
              {t(
                'Полезно, когда в сборке 50+ модов и игра вылетает. Lumos сам временно отключает половину модов и запоминает исходный список, чтобы вы могли всё вернуть в один клик.',
                'Ideal for 50+ modpacks crashing without a clear log culprit. Lumos splits mods safely and remembers the original list.'
              )}
            </p>
            <button
              type="button"
              className="button"
              disabled={!!pending}
              onClick={() =>
                void run('bisect', async () => {
                  const st = await api<BisectState>('mod_bisect_start', { id });
                  setBisect(st);
                  notify(t(`Бисекция запущена: активна половина (${st.active.length} модов)`, `Bisect started: testing ${st.active.length} active mods`));
                })
              }
            >
              <Icon name="spark" size={17} />
              {t('Начать поиск конфликтного мода', 'Start Mod Bisection')}
            </button>
          </>
        ) : bisect.culprit ? (
          <div className="bisect-culprit-box">
            <strong>
              {t('Найден вероятный виновник:', 'Likely culprit found:')} <code>{bisect.culprit}</code>
            </strong>
            <p className="muted">
              {t(
                'Можно оставить только этот мод выключенным и вернуть остальные в исходное состояние.',
                'You can keep only this mod disabled while restoring every other mod.'
              )}
            </p>
            <div className="health-actions">
              <button
                type="button"
                className="button primary"
                disabled={!!pending}
                onClick={() =>
                  void run('bisect-done', async () => {
                    await api('mod_bisect_reset', { id, keepCulpritDisabled: true });
                    setBisect(null);
                    notify(t(`Остальные моды возвращены, «${bisect.culprit}» оставлен выключенным`, `Restored others, kept ${bisect.culprit} disabled`));
                  })
                }
              >
                {t('Выключить только виновника', 'Keep culprit disabled & restore rest')}
              </button>
              <button
                type="button"
                className="button"
                disabled={!!pending}
                onClick={() =>
                  void run('bisect-reset', async () => {
                    await api('mod_bisect_reset', { id, keepCulpritDisabled: false });
                    setBisect(null);
                    notify(t('Все моды возвращены как были до начала', 'All mods restored to original state'));
                  })
                }
              >
                {t('Вернуть всё как было', 'Restore all')}
              </button>
            </div>
          </div>
        ) : (
          <div className="bisect-active-box">
            <p>
              <strong>
                {t(`Шаг ${bisect.step}`, `Step ${bisect.step}`)}
              </strong>{' '}
              · {t(`Сейчас включено ${bisect.active.length} модов, временно выключено ${bisect.sidelined.length}. Запустите Minecraft и проверьте проблему:`, `${bisect.active.length} active, ${bisect.sidelined.length} sidelined. Launch Minecraft and report result:`)}
            </p>
            <div className="health-actions">
              <button
                type="button"
                className="button danger subtle"
                disabled={!!pending}
                onClick={() =>
                  void run('bisect-step', async () => {
                    setBisect(await api<BisectState>('mod_bisect_step', { id, crashed: true }));
                  })
                }
              >
                {t('Краш / ошибка осталась', 'Still crashes')}
              </button>
              <button
                type="button"
                className="button primary"
                disabled={!!pending}
                onClick={() =>
                  void run('bisect-step', async () => {
                    setBisect(await api<BisectState>('mod_bisect_step', { id, crashed: false }));
                  })
                }
              >
                {t('Краш исчез (запустилось!)', 'Worked fine (no crash)')}
              </button>
              <button
                type="button"
                className="button"
                disabled={!!pending}
                onClick={() =>
                  void run('bisect-reset', async () => {
                    await api('mod_bisect_reset', { id, keepCulpritDisabled: false });
                    setBisect(null);
                    notify(t('Бисекция отменена, все моды восстановлены', 'Bisect cancelled and all mods restored'));
                  })
                }
              >
                {t('Отменить', 'Abort')}
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="health-card">
        <div className="health-title">
          <span>
            <img className="health-state-art" src="/art/states/owl-repair.webp" alt="" />
          </span>
          <div>
            <h2>{t('Разбор сбоя', 'Crash analyzer')}</h2>
            <p>{t('Проверка последнего отчёта Minecraft с предложением исправления', 'Inspects the latest Minecraft crash report with suggested fixes')}</p>
          </div>
        </div>
        <CrashPanel
          id={id}
          notify={notify}
          onFixMemory={() =>
            void run('memory', async () => {
              await api('clear_memory_override', { id });
              notify(t('Память возвращена к автоподбору', 'Memory reset to automatic'));
            })
          }
        />
      </section>

      <section className="health-card optimization-card">
        <div className="health-title">
          <span>
            <img className="health-state-art" src="/art/states/mod-install.webp" alt="" />
          </span>
          <div>
            <h2>{t('Совместимые моды оптимизации', 'Compatible performance mods')}</h2>
            <p>{t('Установка из оригинальных проектов Modrinth', 'Installed from official Modrinth projects')}</p>
          </div>
        </div>
        <p className="muted">
          {t(
            'Для Fabric: Sodium, Lithium и FerriteCore; для других загрузчиков выбираются доступные варианты. Несовместимые версии пропускаются с объяснением. Результат зависит от версии игры и оборудования.',
            'For Fabric: Sodium, Lithium, and FerriteCore; compatible alternatives are picked for other loaders. Incompatible versions are skipped with reasons.'
          )}
        </p>
        <button
          className="button"
          disabled={!!pending}
          onClick={() => void run('optimization', async () => notify(await api<string>('optimize_instance', { id })))}
        >
          <Icon name="plus" size={17} />
          {pending === 'optimization' ? t('Подбираем и устанавливаем…', 'Finding & installing…') : t('Добавить оптимизацию в сборку', 'Add performance mods')}
        </button>
        <p className="form-hint">
          {t(
            'Перед изменением закройте игру. Существующие файлы сохраняются в резервной папке. Увеличение FPS не гарантируется.',
            'Close Minecraft before applying. Existing files are backed up first. FPS gains vary by hardware.'
          )}
        </p>
      </section>
    </div>
  );
}
