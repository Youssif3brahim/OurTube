import { useEffect, useState } from 'react';
import { CheckCircle2, FolderOpen, ShieldCheck } from 'lucide-react';
import { interpolate, type Dictionary } from '../i18n/translations';
import type { AppSettings, LanguageCode, ThemeMode } from '../types/ourtube';
import { ModalDialog } from './ModalDialog';
import { pickDownloadFolder } from '../lib/backend';

interface OnboardingDialogProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  dict: Dictionary;
}

export function OnboardingDialog({
  open,
  onClose,
  settings,
  onUpdateSettings,
  dict,
}: OnboardingDialogProps) {
  const [step, setStep] = useState(1);
  const [setupProgress, setSetupProgress] = useState(0);
  const [acknowledged, setAcknowledged] = useState(true);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setSetupProgress(0);
  }, [open]);

  useEffect(() => {
    if (!open || step !== 2 || setupProgress >= 100) return;
    const timer = window.setInterval(() => {
      setSetupProgress((p) => {
        if (p >= 100) {
          window.clearInterval(timer);
          return 100;
        }
        return Math.min(100, p + 25);
      });
    }, 240);
    return () => window.clearInterval(timer);
  }, [open, step, setupProgress]);

  const handleChooseFolder = async () => {
    const chosen = await pickDownloadFolder(settings.downloadFolder);
    if (chosen) {
      onUpdateSettings({ downloadFolder: chosen });
    }
  };

  const handleFinish = () => {
    onUpdateSettings({ onboardingCompleted: true });
    onClose();
  };

  const setLang = (language: LanguageCode) => onUpdateSettings({ language });
  const setTheme = (theme: ThemeMode) => onUpdateSettings({ theme });

  return (
    <ModalDialog
      open={open}
      onClose={handleFinish}
      title={dict.onboarding.title}
      dismissible={settings.onboardingCompleted}
      footer={
        <>
          {step > 1 && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setStep((s) => s - 1)}
            >
              {dict.onboarding.backBtn}
            </button>
          )}
          {step < 3 ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() => setStep((s) => s + 1)}
            >
              {dict.onboarding.nextBtn}
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary"
              disabled={!acknowledged}
              onClick={handleFinish}
            >
              {dict.onboarding.finishBtn}
            </button>
          )}
        </>
      }
    >
      <div className="pill-subtle" style={{ alignSelf: 'flex-start' }}>
        {interpolate(dict.onboarding.stepOf, { step })}
      </div>

      {step === 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>{dict.onboarding.step1Title}</div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 3 }}>
              {dict.onboarding.step1Desc}
            </div>
          </div>

          <div className="field-stack">
            <span className="field-label">{dict.settings.appearanceTitle}</span>
            <div className="pill-row">
              <button
                type="button"
                className={`pill ${settings.language === 'ar' ? 'is-selected' : ''}`}
                onClick={() => setLang('ar')}
              >
                العربية (RTL)
              </button>
              <button
                type="button"
                className={`pill ${settings.language === 'en' ? 'is-selected' : ''}`}
                onClick={() => setLang('en')}
              >
                English (LTR)
              </button>
            </div>
          </div>

          <div className="field-stack">
            <span className="field-label">{dict.settings.themeDark} / {dict.settings.themeLight}</span>
            <div className="pill-row">
              <button
                type="button"
                className={`pill ${settings.theme === 'dark' ? 'is-selected' : ''}`}
                onClick={() => setTheme('dark')}
              >
                {dict.settings.themeDark}
              </button>
              <button
                type="button"
                className={`pill ${settings.theme === 'light' ? 'is-selected' : ''}`}
                onClick={() => setTheme('light')}
              >
                {dict.settings.themeLight}
              </button>
              <button
                type="button"
                className={`pill ${settings.theme === 'system' ? 'is-selected' : ''}`}
                onClick={() => setTheme('system')}
              >
                {dict.settings.themeSystem}
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>{dict.onboarding.step2Title}</div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 3 }}>
              {dict.onboarding.step2Desc}
            </div>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
              <span>
                {setupProgress < 100
                  ? dict.onboarding.step2Downloading
                  : dict.onboarding.step2Ready}
              </span>
              {setupProgress >= 100 && (
                <CheckCircle2 size={16} style={{ color: 'var(--accent)' }} />
              )}
            </div>
            <progress
              className="ot-progress"
              value={setupProgress}
              max={100}
              aria-label={dict.onboarding.step2Title}
            />
          </div>

          <div className="field-stack">
            <label htmlFor="onb-folder" className="field-label">
              {dict.settings.folderTitle}
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="onb-folder"
                className="field-input ltr-isolate"
                style={{ flex: 1 }}
                value={settings.downloadFolder}
                onChange={(e) => onUpdateSettings({ downloadFolder: e.target.value })}
              />
              <button type="button" className="btn-secondary" onClick={handleChooseFolder}>
                <FolderOpen size={15} />
                {dict.settings.browseBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={19} style={{ color: 'var(--accent)' }} />
            <span style={{ fontWeight: 700, fontSize: 15 }}>{dict.onboarding.step3Title}</span>
          </div>
          <div className="card" style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
            {dict.onboarding.step3Desc}
          </div>
          <div className="card card-accent" style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
            {dict.onboarding.step3SpotifyNote}
          </div>
          <div className="card card-warn" style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
            {dict.onboarding.step3DrmNote}
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, cursor: 'pointer' }}>
            <input
              type="checkbox"
              className="ot-checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
            />
            <span>{dict.onboarding.acknowledgeLabel}</span>
          </label>
        </div>
      )}
    </ModalDialog>
  );
}
