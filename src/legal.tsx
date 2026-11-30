import { useEffect, useState } from 'react';
import { Icon } from './icons';
import { useI18n } from './i18n';

export function LegalModal({
  initialTab = 'terms',
  onClose,
}: {
  initialTab?: 'terms' | 'privacy';
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [tab, setTab] = useState<'terms' | 'privacy'>(initialTab);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const title = t('Правовая информация', 'Legal Information');

  return (
    <div className="modal-shade" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={title} className="modal wide">
        <button className="icon-button modal-close" aria-label={t('Закрыть', 'Close')} onClick={onClose}>
          <Icon name="close" />
        </button>
        <h2>{title}</h2>
        <p className="muted">{t('Пользовательское соглашение и политика конфиденциальности Lumos Launcher', 'Lumos Launcher Terms of Use & Privacy Policy')}</p>
      <div className="account-mode compact-tabs" role="tablist" style={{ marginBottom: 14 }}>
        <button type="button" role="tab" aria-selected={tab === 'terms'} aria-pressed={tab === 'terms'} onClick={() => setTab('terms')}>
          {t('Пользовательское соглашение', 'Terms of Use')}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'privacy'} aria-pressed={tab === 'privacy'} onClick={() => setTab('privacy')}>
          {t('Политика конфиденциальности', 'Privacy Policy')}
        </button>
      </div>

      {tab === 'terms' ? (
        <div className="legal-doc" style={{ display: 'grid', gap: 10, fontSize: 13.5, lineHeight: 1.6, maxHeight: '55vh', overflowY: 'auto', paddingRight: 6 }}>
          <p><strong>1. {t('Общие положения', 'General')}</strong> — Lumos Launcher {t('распространяется бесплатно по открытой лицензии MIT «как есть» (AS IS). Лаунчер не является официальным продуктом Mojang AB или Microsoft Corporation.', 'is free, open-source software distributed under the MIT License "as is". It is not affiliated with Mojang AB or Microsoft Corporation.')}</p>
          <p><strong>2. {t('Профили и моды', 'Profiles & Mods')}</strong> — {t('Вы самостоятельно несёте ответственность за устанавливаемые сборки, моды, ресурспаки и соблюдение правил серверов. Локальные профили работают офлайн на вашем устройстве; вход через Microsoft использует официальные сервисы авторизации.', 'You are responsible for installed modpacks, mods, resource packs, and server rules. Offline profiles remain local; Microsoft sign-in uses official authentication endpoints.')}</p>
          <p><strong>3. {t('Онлайн-функции (Друзья и Комнаты)', 'Online Features (Friends & Rooms)')}</strong> — {t('При создании облачного аккаунта Lumos запрещены спам, оскорбления, выдача себя за других и попытки обхода ограничений доступа. Учётная запись может быть ограничена при нарушении правил.', 'When using an optional Lumos cloud account, spam, abuse, impersonation, and unauthorized access attempts are prohibited.')}</p>
          <p><strong>4. {t('Соблюдение авторских прав', 'Third-Party Content')}</strong> — {t('Моды, шейдеры и метаданные загружаются напрямую с публичных платформ (Modrinth, CurseForge, Mojang).', 'Mods, shaders, and metadata are fetched directly from public platforms (Modrinth, CurseForge, Mojang).')}</p>
        </div>
      ) : (
        <div className="legal-doc" style={{ display: 'grid', gap: 10, fontSize: 13.5, lineHeight: 1.6, maxHeight: '55vh', overflowY: 'auto', paddingRight: 6 }}>
          <p><strong>1. {t('Ноль скрытой телеметрии', 'Zero Hidden Telemetry')}</strong> — {t('Lumos Launcher не собирает аналитику, не показывает рекламу и не отправляет ваши локальные файлы, миры или списки сборок третьим лицам.', 'Lumos Launcher collects zero hidden telemetry, serves zero ads, and never uploads your local worlds or instance lists.')}</p>
          <p><strong>2. {t('Локальное хранение', 'Local Storage')}</strong> — {t('Настройки, профили, скины и токены сессии хранятся исключительно на вашем компьютере в каталоге приложения.', 'Settings, profiles, skins, and session tokens are stored locally on your PC in the app data directory.')}</p>
          <p><strong>3. {t('Облачный аккаунт Lumos (по желанию)', 'Optional Lumos Cloud Account')}</strong> — {t('Если вы сами регистрируетесь во вкладке «Друзья», на сервере Supabase сохраняются только ваш email, никнейм, хэш загруженного скина, список друзей, сообщения и открытые кооп-комнаты.', 'Only if you choose to register in Friends, your email, username, uploaded skin hash, friendships, messages, and open rooms are stored on Supabase.')}</p>
          <p><strong>4. {t('Внешние запросы', 'External Requests')}</strong> — {t('Сетевые запросы выполняются только по вашему действию: проверка версий Mojang/Fabric/Forge/NeoForge/Quilt, поиск в Modrinth/CurseForge и отправка лога на mclo.gs по кнопке.', 'Network requests occur only on your action: version manifests, Modrinth/CurseForge search, and user-initiated mclo.gs log uploads.')}</p>
        </div>
      )}
      </div>
    </div>
  );
}
