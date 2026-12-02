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

  const title = t('Официальные документы Lumos', 'Official Legal Documents');

  return (
    <div className="modal-shade" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={title} className="modal wide">
        <button className="icon-button modal-close" aria-label={t('Закрыть', 'Close')} onClick={onClose}>
          <Icon name="close" />
        </button>
        <h2>{title}</h2>
        <p className="muted">
          {t('Редакция № 2.1 от 02.12.2026 · Copyright (C) 2026 roverWayDev · Лицензия GNU GPL-3.0-only (Open Source)', 'Revision 2.1 (Dec 2, 2026) · Copyright (C) 2026 roverWayDev · GNU GPL-3.0-only Open Source License')}
        </p>

        <div className="account-mode compact-tabs" role="tablist" style={{ marginBottom: 14 }}>
          <button type="button" role="tab" aria-selected={tab === 'terms'} aria-pressed={tab === 'terms'} onClick={() => setTab('terms')}>
            {t('Пользовательское соглашение', 'Terms of Use')}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'privacy'} aria-pressed={tab === 'privacy'} onClick={() => setTab('privacy')}>
            {t('Политика конфиденциальности', 'Privacy Policy')}
          </button>
        </div>

        {tab === 'terms' ? (
          <div className="legal-doc" style={{ display: 'grid', gap: 12, fontSize: 13.5, lineHeight: 1.65, maxHeight: '55vh', overflowY: 'auto', padding: '14px 16px', borderRadius: 12, border: '1px solid var(--edge)', background: 'var(--surface)' }}>
            <p><strong>{t('Статья 1. Общие положения', 'Article 1. General Provisions')}</strong><br />
              {t('1.1. Настоящее Соглашение регулирует использование ПО Lumos Launcher, установщика и встроенного модуля Lumos Skins.', '1.1. This Agreement governs the use of Lumos Launcher software, its installer, and bundled Lumos Skins module.')}<br />
              {t('1.2. ПО распространяется бесплатно по лицензии GNU GPL-3.0-only (производные работы обязаны сохранять открытый код; бренд, логотип и маскот Lumos зарезервированы за официальным проектом) и не является официальным продуктом Mojang AB или Microsoft Corporation.', '1.2. Software is distributed free under the GNU GPL-3.0-only License (derivatives must remain open-source; Lumos name, logo & mascot are reserved for official releases) and is not affiliated with Mojang AB or Microsoft Corporation.')}
            </p>
            <p><strong>{t('Статья 2. Профили, сборки и внешние сервисы', 'Article 2. Profiles, Instances & External Services')}</strong><br />
              {t('2.1. Пользователь самостоятельно отвечает за устанавливаемые сборки, моды и соблюдение правил игровых серверов и Minecraft EULA.', '2.1. Users are solely responsible for installed modpacks, mods, server rules, and compliance with the Minecraft EULA.')}<br />
              {t('2.2. Файлы игры, Java и моды загружаются напрямую с публичных сервисов (Mojang, Modrinth, CurseForge, Adoptium).', '2.2. Game files, Java, and mods are fetched directly from public platforms (Mojang, Modrinth, CurseForge, Adoptium).')}
            </p>
            <p><strong>{t('Статья 3. Облачная учётная запись (НЕ лицензия Minecraft)', 'Article 3. Cloud Account (NOT a Minecraft License)')}</strong><br />
              {t('3.1. Аккаунт Lumos бесплатен и предназначен только для друзей, чата, комнат и скинов Lumos. Он НЕ является аккаунтом Mojang/Microsoft и НЕ даёт доступа к лицензионным серверам (online-mode=true) без собственной лицензии Minecraft.', '3.1. A Lumos Account is free and only provides friends, chat, rooms, and Lumos skins. It is NOT a Mojang/Microsoft account and grants NO access to official/licensed servers (online-mode=true) without your own Minecraft license.')}<br />
              {t('3.2. Запрещены спам, оскорбления, вредоносный контент и попытки взлома API.', '3.2. Spam, abuse, harmful content, and unauthorized API attempts are prohibited.')}
            </p>
            <p><strong>{t('Статья 4. Ограничение ответственности и отказ от претензий', 'Article 4. Limitation of Liability')}</strong><br />
              {t('4.1. ПО предоставляется бесплатно «КАК ЕСТЬ» (AS IS) без каких-либо гарантий (WITHOUT ANY WARRANTY) по лицензии GNU GPL-3.0. Добровольные донаты (Boosty и др.) не являются покупкой игровой лицензии или услуг.', '4.1. Software is provided free "AS IS" WITHOUT ANY WARRANTY under GNU GPL-3.0. Voluntary donations (Boosty, etc.) do not purchase a game license or paid service.')}<br />
              {t('4.2. Разработчики не несут ответственности за отказ в доступе на лицензионные или сторонние серверы, блокировки и потерю локальных данных.', '4.2. Developers assume no liability for denied access to licensed or third-party servers, bans, or data loss.')}
            </p>
          </div>
        ) : (
          <div className="legal-doc" style={{ display: 'grid', gap: 12, fontSize: 13.5, lineHeight: 1.65, maxHeight: '55vh', overflowY: 'auto', padding: '14px 16px', borderRadius: 12, border: '1px solid var(--edge)', background: 'var(--surface)' }}>
            <p><strong>{t('Статья 1. Отсутствие скрытой телеметрии', 'Article 1. Zero Hidden Telemetry')}</strong><br />
              {t('1.1. Lumos Launcher не содержит рекламы, скрытых трекеров или фонового сбора аналитики.', '1.1. Lumos Launcher contains no ads, hidden trackers, or background analytics collection.')}
            </p>
            <p><strong>{t('Статья 2. Локальное хранение на ПК', 'Article 2. Local PC Storage')}</strong><br />
              {t('2.1. Сборки, миры, скины, настройки, кэш изображений и токены хранятся исключительно на устройстве Пользователя (%APPDATA%\\app.lumos.launcher).', '2.1. Instances, worlds, skins, settings, image cache, and tokens stay solely on your PC (%APPDATA%\\app.lumos.launcher).')}
            </p>
            <p><strong>{t('Статья 3. Добровольный облачный аккаунт (Supabase)', 'Article 3. Optional Cloud Account (Supabase)')}</strong><br />
              {t('3.1. При регистрации во вкладке «Друзья» сохраняются только email, никнейм, хэш скина, список друзей, сообщения и кооп-комнаты.', '3.1. Only if you register in Friends, your email, username, skin hash, friendships, messages, and open rooms are stored.')}
            </p>
            <p><strong>{t('Статья 4. Защита логов при отправке', 'Article 4. Log Redaction')}</strong><br />
              {t('4.1. Логи отправляются на mclo.gs только по кнопке; имя пользователя Windows и токены автоматически скрываются.', '4.1. Crash logs upload to mclo.gs only on explicit click; Windows usernames and tokens are redacted automatically.')}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
