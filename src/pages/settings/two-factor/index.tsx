import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Divider,
  Flex,
  Input,
  Modal,
  QRCode,
  Row,
  Segmented,
  Space,
  Spin,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Lock,
  Mail,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';

const RECOMMENDED_AUTHENTICATOR_URL =
  'https://play.google.com/store/apps/details?id=com.authenticator.fzeetechz';
import { useAuth } from 'src/contexts/AuthContext';
import { isAdminUser } from 'src/config/permissions';
import { authService } from 'src/services/auth/authService';
import { handleApiError } from 'src/services/api/apiClient';

const { Title, Text } = Typography;

type TwoFactorStatus = {
  enabled: boolean;
  emailEnabled: boolean;
  totpEnabled: boolean;
  email: string;
  maskedEmail: string;
};

type TotpSetupPayload = {
  secret: string;
  secretFormatted: string;
  otpauthUri: string;
  issuer: string;
  accountName: string;
};

type ActionModalState =
  | null
  | {
      type: 'enable_email' | 'disable_email' | 'disable_totp';
    };

const TwoFactorSettingsPage = () => {
  const { user, updateUser } = useAuth();
  const isAdmin = isAdminUser(user);

  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);

  // TOTP Setup Modal state
  const [totpSetupOpen, setTotpSetupOpen] = useState(false);
  const [totpSetupLoading, setTotpSetupLoading] = useState(false);
  const [totpSetupData, setTotpSetupData] = useState<TotpSetupPayload | null>(null);
  const [totpEnableCode, setTotpEnableCode] = useState('');
  const [totpEnableSubmitting, setTotpEnableSubmitting] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Email / Disable Verification Modal state
  const [actionModal, setActionModal] = useState<ActionModalState>(null);
  const [verifyMethod, setVerifyMethod] = useState<'email' | 'totp'>('email');
  const [verifyCode, setVerifyCode] = useState('');
  const [actionSubmitting, setActionSubmitting] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const syncUserTwoFactor = useCallback(
    (nextStatus: TwoFactorStatus) => {
      if (!user) return;
      updateUser({
        ...user,
        twoFactor: {
          emailEnabled: nextStatus.emailEnabled,
          totpEnabled: nextStatus.totpEnabled,
        },
      } as any);
    },
    [updateUser, user]
  );

  const fetchStatus = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await authService.getTwoFactorStatus();
      const data: TwoFactorStatus = res?.data || {
        enabled: false,
        emailEnabled: false,
        totpEnabled: false,
        email: user?.email || '',
        maskedEmail: user?.email || '',
      };
      setStatus(data);
    } catch (error) {
      const apiErr = handleApiError(error);
      message.error(apiErr.message || 'Unable to load 2FA configuration');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, user?.email]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  // --- Authenticator (TOTP) Setup ---
  const openTotpSetup = async () => {
    setTotpSetupOpen(true);
    setTotpSetupLoading(true);
    setTotpEnableCode('');
    setCopiedSecret(false);
    setModalError(null);
    try {
      const res = await authService.setupTotpTwoFactor();
      setTotpSetupData(res?.data || null);
    } catch (error) {
      const apiErr = handleApiError(error);
      message.error(apiErr.message || 'Unable to start Authenticator setup');
      setTotpSetupOpen(false);
    } finally {
      setTotpSetupLoading(false);
    }
  };

  const handleCopySecret = async () => {
    if (!totpSetupData?.secret) return;
    try {
      await navigator.clipboard.writeText(totpSetupData.secret);
      setCopiedSecret(true);
      message.success('Setup key copied to clipboard');
      setTimeout(() => setCopiedSecret(false), 2500);
    } catch {
      message.warning('Copy failed — please select and copy manually.');
    }
  };

  const handleConfirmTotpEnable = async (codeOverride?: string) => {
    const clean = (codeOverride ?? totpEnableCode).replace(/\D/g, '');
    if (clean.length !== 6) {
      setModalError('Enter the 6-digit code shown in your Authenticator app.');
      return;
    }
    setTotpEnableSubmitting(true);
    setModalError(null);
    try {
      const res = await authService.verifyEnableTotpTwoFactor(clean);
      const updated: TwoFactorStatus = {
        enabled: Boolean(res?.data?.enabled),
        emailEnabled: Boolean(res?.data?.emailEnabled),
        totpEnabled: Boolean(res?.data?.totpEnabled),
        email: status?.email || user?.email || '',
        maskedEmail: status?.maskedEmail || user?.email || '',
      };
      setStatus(updated);
      syncUserTwoFactor(updated);
      setTotpSetupOpen(false);
      message.success(res?.message || 'Authenticator App (TOTP) enabled!');
    } catch (error) {
      const apiErr = handleApiError(error);
      setModalError(apiErr.message || 'Invalid authenticator code.');
    } finally {
      setTotpEnableSubmitting(false);
    }
  };

  // --- Action Verification Modal (Enable Email, Disable Email, Disable TOTP) ---
  const sendActionEmailOtp = async (
    actionType: 'enable_email' | 'disable_email' | 'disable_totp'
  ) => {
    setSendingOtp(true);
    setModalError(null);
    try {
      const res = await authService.sendAdminTwoFactorOtp(actionType);
      setOtpSent(true);
      setResendCooldown(30);
      message.success(res?.message || 'Verification OTP sent to your email.');
    } catch (error) {
      const apiErr = handleApiError(error);
      const errMsg = apiErr.message || 'Failed to send Email OTP.';
      setModalError(errMsg);
      message.error(errMsg);
    } finally {
      setSendingOtp(false);
    }
  };

  const openActionModal = async (
    type: 'enable_email' | 'disable_email' | 'disable_totp'
  ) => {
    setActionModal({ type });
    setVerifyCode('');
    setModalError(null);
    setOtpSent(false);
    setResendCooldown(0);

    const canUseTotp = Boolean(status?.totpEnabled);
    const defaultMethod: 'email' | 'totp' =
      type === 'disable_totp' || (type === 'disable_email' && canUseTotp)
        ? 'totp'
        : 'email';

    setVerifyMethod(defaultMethod);
    if (defaultMethod === 'email') {
      await sendActionEmailOtp(type);
    }
  };

  const handleActionMethodSwitch = async (nextMethod: 'email' | 'totp') => {
    setVerifyMethod(nextMethod);
    setVerifyCode('');
    setModalError(null);
    if (nextMethod === 'email' && actionModal && !otpSent) {
      await sendActionEmailOtp(actionModal.type);
    }
  };

  const handleConfirmAction = async (codeOverride?: string) => {
    if (!actionModal) return;
    const clean = (codeOverride ?? verifyCode).replace(/\D/g, '');
    if (clean.length !== 6) {
      setModalError('Please enter the 6-digit verification code.');
      return;
    }

    setActionSubmitting(true);
    setModalError(null);
    try {
      let res: any;
      if (actionModal.type === 'enable_email') {
        res = await authService.toggleEmailTwoFactor({
          enable: true,
          method: verifyMethod,
          code: clean,
        });
      } else if (actionModal.type === 'disable_email') {
        res = await authService.toggleEmailTwoFactor({
          enable: false,
          method: verifyMethod,
          code: clean,
        });
      } else {
        res = await authService.disableTotpTwoFactor({
          method: verifyMethod,
          code: clean,
        });
      }

      const updated: TwoFactorStatus = {
        enabled: Boolean(res?.data?.enabled),
        emailEnabled: Boolean(res?.data?.emailEnabled),
        totpEnabled: Boolean(res?.data?.totpEnabled),
        email: status?.email || user?.email || '',
        maskedEmail: status?.maskedEmail || user?.email || '',
      };
      setStatus(updated);
      syncUserTwoFactor(updated);
      setActionModal(null);
      message.success(res?.message || 'Security setting updated!');
    } catch (error) {
      const apiErr = handleApiError(error);
      setModalError(apiErr.message || 'Verification failed. Please retry.');
    } finally {
      setActionSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="module-page" style={{ display: 'flex', justifyContent: 'center', padding: 64 }}>
        <Spin size="large" tip="Loading security settings..." />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="module-page">
        <Alert
          type="warning"
          showIcon
          message="Admin Access Required"
          description="Two-Factor Authentication configuration is restricted to Administrator accounts."
        />
      </div>
    );
  }

  const anyEnabled = Boolean(status?.enabled);
  const actionMeta =
    actionModal?.type === 'enable_email'
      ? {
          title: 'Verify to Enable Email OTP',
          subtitle: 'Confirm ownership of your account to activate Email OTP on login.',
          buttonText: 'Verify & Enable Email OTP',
          danger: false,
        }
      : actionModal?.type === 'disable_email'
        ? {
            title: 'Verify to Disable Email OTP',
            subtitle: 'Enter an Email OTP or Authenticator code to turn off Email OTP 2FA.',
            buttonText: 'Verify & Disable Email OTP',
            danger: true,
          }
        : {
            title: 'Verify to Disable Authenticator (TOTP)',
            subtitle: 'Enter your Authenticator code or verify via Email OTP to unlink your Authenticator.',
            buttonText: 'Verify & Disable Authenticator',
            danger: true,
          };

  return (
    <div className="module-page">
      {/* Hero Banner */}
      <Card
        bordered={false}
        style={{
          marginBottom: 20,
          borderRadius: 16,
          background: anyEnabled
            ? 'linear-gradient(135deg, #9E121F 0%, #8B0D18 55%, #5C060E 100%)'
            : 'linear-gradient(135deg, #1E293B 0%, #0F172A 100%)',
          color: '#FFFFFF',
          boxShadow: anyEnabled
            ? '0 12px 28px rgba(139, 13, 24, 0.22)'
            : '0 10px 24px rgba(15, 23, 42, 0.16)',
        }}
        styles={{ body: { padding: '22px 24px' } }}
      >
        <Flex justify="space-between" align="center" wrap="wrap" gap={16}>
          <Flex align="center" gap={16}>
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: 16,
                background: 'rgba(255, 255, 255, 0.16)',
                border: '1px solid rgba(255, 255, 255, 0.28)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#FFFFFF',
                flexShrink: 0,
              }}
            >
              {anyEnabled ? <ShieldCheck size={28} /> : <ShieldAlert size={28} />}
            </div>

            <div>
              <Flex align="center" gap={10} wrap="wrap">
                <Title level={4} style={{ margin: 0, color: '#FFFFFF' }}>
                  {anyEnabled
                    ? 'Admin Two-Factor Authentication is Active'
                    : 'Protect Your Admin Account with 2FA'}
                </Title>
                <Tag
                  color={anyEnabled ? 'green' : 'gold'}
                  style={{ margin: 0, fontWeight: 600 }}
                >
                  {anyEnabled ? 'Protected' : 'Disabled'}
                </Tag>
              </Flex>
              <Text
                style={{
                  color: 'rgba(255, 255, 255, 0.86)',
                  display: 'block',
                  marginTop: 4,
                  fontSize: 13.5,
                }}
              >
                {anyEnabled
                  ? `Signing in to ${status?.email || 'your admin account'} requires a 6-digit verification code.`
                  : 'Enable Authenticator App (TOTP) or Email OTP verification before Admin sign-in.'}
              </Text>
            </div>
          </Flex>

          <Space wrap>
            {status?.totpEnabled && (
              <Tag color="rgba(255,255,255,0.18)" style={{ color: '#fff', border: '1px solid rgba(255,255,255,0.35)', padding: '4px 10px' }}>
                <Space size={6}>
                  <Smartphone size={13} />
                  <span>Authenticator ON</span>
                </Space>
              </Tag>
            )}
            {status?.emailEnabled && (
              <Tag color="rgba(255,255,255,0.18)" style={{ color: '#fff', border: '1px solid rgba(255,255,255,0.35)', padding: '4px 10px' }}>
                <Space size={6}>
                  <Mail size={13} />
                  <span>Email OTP ON</span>
                </Space>
              </Tag>
            )}
            <Button
              ghost
              icon={<RefreshCw size={14} />}
              onClick={fetchStatus}
              style={{ borderColor: 'rgba(255,255,255,0.4)', color: '#fff' }}
            >
              Refresh
            </Button>
          </Space>
        </Flex>
      </Card>

      {/* Two Method Cards */}
      <Row gutter={[16, 16]}>
        {/* Authenticator App (TOTP) */}
        <Col xs={24} lg={12}>
          <Card
            bordered={false}
            style={{
              height: '100%',
              borderRadius: 16,
              border: status?.totpEnabled
                ? '1.5px solid #bbf7d0'
                : '1px solid #e2e8f0',
            }}
            styles={{
              body: {
                padding: 22,
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
                justifyContent: 'space-between',
              },
            }}
          >
            <div>
              <Flex justify="space-between" align="flex-start" gap={12}>
                <Flex gap={14} align="center">
                  <div
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: 12,
                      background: status?.totpEnabled ? '#dcfce7' : '#f1f5f9',
                      color: status?.totpEnabled ? '#15803d' : '#475569',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <QrCode size={22} />
                  </div>
                  <div>
                    <Title level={5} style={{ margin: 0 }}>
                      Authenticator App (TOTP)
                    </Title>
                    <Text type="secondary" style={{ fontSize: 12.5 }}>
                      Time-based 6-digit verification codes
                    </Text>
                  </div>
                </Flex>

                <Tag color={status?.totpEnabled ? 'success' : 'default'}>
                  {status?.totpEnabled ? 'Enabled' : 'Not Setup'}
                </Tag>
              </Flex>

              <Divider style={{ margin: '16px 0' }} />

              <Text style={{ color: '#475569', fontSize: 13.5, display: 'block', marginBottom: 12 }}>
                Scan a QR code with your authenticator app to generate offline 30-second verification codes—even without internet or email delay.
              </Text>

              <div
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  borderRadius: 12,
                  padding: '10px 12px',
                  marginBottom: 14,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <Text strong style={{ fontSize: 12.5, color: '#8B0D18', display: 'block' }}>
                    Recommended: Cool Authenticator
                  </Text>
                  <Text style={{ fontSize: 11.5, color: '#64748B' }}>
                    Fast QR setup & offline TOTP codes on Android
                  </Text>
                </div>
                <Button
                  size="small"
                  type="primary"
                  href={RECOMMENDED_AUTHENTICATOR_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  icon={<ExternalLink size={12} />}
                >
                  Get App
                </Button>
              </div>

              <Space wrap size={[6, 6]} style={{ marginBottom: 18 }}>
                <Tag color="red">Cool Authenticator (Recommended)</Tag>
                <Tag>Google Authenticator</Tag>
                <Tag>Microsoft Authenticator</Tag>
                <Tag>Authy</Tag>
              </Space>
            </div>

            <div>
              {status?.totpEnabled ? (
                <Button
                  danger
                  size="large"
                  block
                  icon={<Lock size={15} />}
                  onClick={() => openActionModal('disable_totp')}
                >
                  Disable Authenticator App
                </Button>
              ) : (
                <Button
                  type="primary"
                  size="large"
                  block
                  icon={<Smartphone size={15} />}
                  onClick={openTotpSetup}
                >
                  Setup & Enable Authenticator
                </Button>
              )}
            </div>
          </Card>
        </Col>

        {/* Email OTP */}
        <Col xs={24} lg={12}>
          <Card
            bordered={false}
            style={{
              height: '100%',
              borderRadius: 16,
              border: status?.emailEnabled
                ? '1.5px solid #bfdbfe'
                : '1px solid #e2e8f0',
            }}
            styles={{
              body: {
                padding: 22,
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
                justifyContent: 'space-between',
              },
            }}
          >
            <div>
              <Flex justify="space-between" align="flex-start" gap={12}>
                <Flex gap={14} align="center">
                  <div
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: 12,
                      background: status?.emailEnabled ? '#dbeafe' : '#f1f5f9',
                      color: status?.emailEnabled ? '#1d4ed8' : '#475569',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Mail size={22} />
                  </div>
                  <div>
                    <Title level={5} style={{ margin: 0 }}>
                      Email OTP Verification
                    </Title>
                    <Text type="secondary" style={{ fontSize: 12.5 }}>
                      Receive a 6-digit login code via email
                    </Text>
                  </div>
                </Flex>

                <Tag color={status?.emailEnabled ? 'processing' : 'default'}>
                  {status?.emailEnabled ? 'Enabled' : 'Disabled'}
                </Tag>
              </Flex>

              <Divider style={{ margin: '16px 0' }} />

              <Text style={{ color: '#475569', fontSize: 13.5, display: 'block', marginBottom: 14 }}>
                Every time you sign in, a one-time 6-digit code valid for 10 minutes is emailed using your configured CRM Sender Email.
              </Text>

              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 10,
                  padding: '10px 12px',
                  marginBottom: 18,
                }}
              >
                <Text type="secondary" style={{ fontSize: 11.5, display: 'block' }}>
                  Verification Email Address
                </Text>
                <Text strong style={{ fontSize: 13 }}>
                  {status?.email || user?.email || 'No email configured'}
                </Text>
              </div>
            </div>

            <div>
              {status?.emailEnabled ? (
                <Button
                  danger
                  size="large"
                  block
                  icon={<Lock size={15} />}
                  onClick={() => openActionModal('disable_email')}
                >
                  Disable Email OTP
                </Button>
              ) : (
                <Button
                  type="primary"
                  size="large"
                  block
                  icon={<Mail size={15} />}
                  onClick={() => openActionModal('enable_email')}
                >
                  Enable Email OTP
                </Button>
              )}
            </div>
          </Card>
        </Col>
      </Row>

      {/* Security Info Card */}
      <Card bordered={false} style={{ marginTop: 16, borderRadius: 16 }}>
        <Row gutter={[16, 12]} align="middle">
          <Col xs={24} md={8}>
            <Flex gap={10} align="center">
              <CheckCircle2 size={18} color="#16a34a" style={{ flexShrink: 0 }} />
              <Text style={{ fontSize: 13 }}>
                <strong>Dual Method Ready:</strong> Enable either method or both together as fallback.
              </Text>
            </Flex>
          </Col>
          <Col xs={24} md={8}>
            <Flex gap={10} align="center">
              <KeyRound size={18} color="#2563eb" style={{ flexShrink: 0 }} />
              <Text style={{ fontSize: 13 }}>
                <strong>Protected Toggles:</strong> Enabling or disabling requires OTP / TOTP verification.
              </Text>
            </Flex>
          </Col>
          <Col xs={24} md={8}>
            <Flex gap={10} align="center">
              <ShieldCheck size={18} color="#8B0D18" style={{ flexShrink: 0 }} />
              <Text style={{ fontSize: 13 }}>
                <strong>Encrypted Secrets:</strong> TOTP keys are encrypted with AES-256 on the server.
              </Text>
            </Flex>
          </Col>
        </Row>
      </Card>

      {/* TOTP Setup Modal */}
      <Modal
        open={totpSetupOpen}
        onCancel={() => {
          if (!totpEnableSubmitting) setTotpSetupOpen(false);
        }}
        footer={null}
        width={470}
        title={
          <Space>
            <Smartphone size={18} />
            <span>Setup Authenticator App (TOTP)</span>
          </Space>
        }
      >
        {totpSetupLoading ? (
          <div style={{ padding: 48, textAlign: 'center' }}>
            <Spin tip="Generating secure key..." />
          </div>
        ) : totpSetupData ? (
          <div>
            <Text type="secondary" style={{ display: 'block', marginBottom: 10, fontSize: 13 }}>
              <strong>Step 1:</strong> Scan this QR code in{' '}
              <a
                href={RECOMMENDED_AUTHENTICATOR_URL}
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontWeight: 600, color: '#8B0D18' }}
              >
                Cool Authenticator
              </a>{' '}
              (Recommended), Google Authenticator, Microsoft Authenticator, or Authy.
            </Text>

            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: 10,
                padding: '8px 12px',
                marginBottom: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <Text style={{ fontSize: 12, color: '#7F1D1D' }}>
                Don&apos;t have an authenticator app installed yet?
              </Text>
              <Button
                size="small"
                type="link"
                href={RECOMMENDED_AUTHENTICATOR_URL}
                target="_blank"
                rel="noopener noreferrer"
                icon={<ExternalLink size={12} />}
                style={{ padding: 0, fontWeight: 600 }}
              >
                Download Cool Authenticator
              </Button>
            </div>

            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 14,
                padding: 18,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 12,
                marginBottom: 16,
              }}
            >
              <div
                style={{
                  background: '#fff',
                  padding: 10,
                  borderRadius: 12,
                  border: '1px solid #e2e8f0',
                }}
              >
                <QRCode value={totpSetupData.otpauthUri} size={176} bordered={false} />
              </div>

              <div style={{ width: '100%', textAlign: 'center' }}>
                <Text type="secondary" style={{ fontSize: 11.5, display: 'block', marginBottom: 4 }}>
                  Or enter this setup key manually:
                </Text>
                <Flex
                  align="center"
                  justify="center"
                  gap={8}
                  style={{
                    background: '#fff',
                    border: '1px solid #cbd5e1',
                    borderRadius: 8,
                    padding: '6px 10px',
                  }}
                >
                  <Text code style={{ fontSize: 12.5, margin: 0 }}>
                    {totpSetupData.secretFormatted}
                  </Text>
                  <Button
                    type="text"
                    size="small"
                    icon={copiedSecret ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
                    onClick={handleCopySecret}
                  />
                </Flex>
              </div>
            </div>

            <Text type="secondary" style={{ display: 'block', marginBottom: 10, fontSize: 13 }}>
              <strong>Step 2:</strong> Enter the 6-digit code displayed in the app to activate.
            </Text>

            {modalError && (
              <Alert
                type="error"
                showIcon
                message={modalError}
                style={{ marginBottom: 12 }}
              />
            )}

            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
              <Input.OTP
                length={6}
                size="large"
                value={totpEnableCode}
                onChange={(val) => {
                  setTotpEnableCode(val);
                  if (val.replace(/\D/g, '').length === 6) {
                    handleConfirmTotpEnable(val);
                  }
                }}
                disabled={totpEnableSubmitting}
              />
            </div>

            <Flex gap={10}>
              <Button
                block
                size="large"
                disabled={totpEnableSubmitting}
                onClick={() => setTotpSetupOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="primary"
                block
                size="large"
                loading={totpEnableSubmitting}
                disabled={totpEnableCode.replace(/\D/g, '').length !== 6}
                onClick={() => handleConfirmTotpEnable()}
              >
                Verify & Enable
              </Button>
            </Flex>
          </div>
        ) : null}
      </Modal>

      {/* Verification Modal for Enable Email OTP / Disable Email OTP / Disable TOTP */}
      <Modal
        open={Boolean(actionModal)}
        onCancel={() => {
          if (!actionSubmitting) setActionModal(null);
        }}
        footer={null}
        width={440}
        title={
          <Space>
            <ShieldCheck size={18} />
            <span>{actionMeta.title}</span>
          </Space>
        }
      >
        <Text type="secondary" style={{ display: 'block', marginBottom: 14, fontSize: 13 }}>
          {actionMeta.subtitle}
        </Text>

        {status?.totpEnabled && (
          <div style={{ marginBottom: 16 }}>
            <Segmented
              block
              value={verifyMethod}
              onChange={(val) => handleActionMethodSwitch(val as 'email' | 'totp')}
              options={[
                {
                  value: 'totp',
                  label: (
                    <Space size={6}>
                      <Smartphone size={14} />
                      <span>Authenticator TOTP</span>
                    </Space>
                  ),
                },
                {
                  value: 'email',
                  label: (
                    <Space size={6}>
                      <Mail size={14} />
                      <span>Email OTP</span>
                    </Space>
                  ),
                },
              ]}
            />
          </div>
        )}

        {modalError && (
          <Alert
            type="error"
            showIcon
            message={modalError}
            style={{ marginBottom: 14 }}
          />
        )}

        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: 16,
            marginBottom: 16,
          }}
        >
          <Text style={{ display: 'block', marginBottom: 12, fontSize: 12.5, color: '#475569' }}>
            {verifyMethod === 'totp'
              ? 'Enter the 6-digit code from your Authenticator app.'
              : `Enter the 6-digit verification code sent to ${status?.maskedEmail || user?.email}.`}
          </Text>

          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: verifyMethod === 'email' ? 12 : 0 }}>
            <Input.OTP
              length={6}
              size="large"
              value={verifyCode}
              onChange={(val) => {
                setVerifyCode(val);
                if (val.replace(/\D/g, '').length === 6) {
                  handleConfirmAction(val);
                }
              }}
              disabled={actionSubmitting}
            />
          </div>

          {verifyMethod === 'email' && actionModal && (
            <Flex justify="space-between" align="center">
              <Text type="secondary" style={{ fontSize: 12 }}>
                {otpSent ? 'Need a fresh code?' : 'Send verification code to your email'}
              </Text>
              <Button
                type="link"
                size="small"
                loading={sendingOtp}
                disabled={resendCooldown > 0}
                onClick={() => sendActionEmailOtp(actionModal.type)}
              >
                {resendCooldown > 0
                  ? `Resend in ${resendCooldown}s`
                  : otpSent
                    ? 'Resend OTP'
                    : 'Send OTP'}
              </Button>
            </Flex>
          )}
        </div>

        <Flex gap={10}>
          <Button
            block
            size="large"
            disabled={actionSubmitting}
            onClick={() => setActionModal(null)}
          >
            Cancel
          </Button>
          <Button
            type="primary"
            danger={actionMeta.danger}
            block
            size="large"
            loading={actionSubmitting}
            disabled={verifyCode.replace(/\D/g, '').length !== 6}
            onClick={() => handleConfirmAction()}
          >
            {actionMeta.buttonText}
          </Button>
        </Flex>
      </Modal>
    </div>
  );
};

export default TwoFactorSettingsPage;
