/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
import {
  Alert,
  Button,
  Checkbox,
  Col,
  Flex,
  Form,
  Input,
  message,
  Row,
  Segmented,
  Space,
  Switch,
  Tag,
  theme,
  Tooltip,
  Typography,
} from 'antd';
import { MoonOutlined, SunOutlined } from '@ant-design/icons';
import { ArrowLeft, ExternalLink, Mail, RefreshCw, ShieldCheck, Smartphone } from 'lucide-react';
import { useMediaQuery } from 'react-responsive';
import { PATH_DASHBOARD, PATH_AUTH } from '../../constants';
import { useNavigate, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { toggleTheme } from '../../redux/theme/themeSlice';
import { RootState } from '../../redux/store';
import { useAuth } from '../../hooks';
import { handleApiError } from '../../services/api/apiClient';
import { authService } from '../../services/auth/authService';
import AuthLeft from '../../components/auth/AuthLeft';

const { Title, Text } = Typography;

type FieldType = {
  email?: string;
  password?: string;
  remember?: boolean;
};

export const SignInPage = () => {
  const {
    token: { colorBgContainer },
  } = theme.useToken();
  const isMobile = useMediaQuery({ maxWidth: 769 });
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const { mytheme } = useSelector((state: RootState) => state.theme);
  const {
    login,
    verifyTwoFactorLogin,
    pendingTwoFactor: challenge,
    clearTwoFactorChallenge,
  } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeMethod, setActiveMethod] = useState<'totp' | 'email'>('totp');
  const [otpCode, setOtpCode] = useState('');
  const [verifying2FA, setVerifying2FA] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [emailOtpSentOnce, setEmailOtpSentOnce] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (challenge) {
      setActiveMethod(challenge.defaultMethod || 'totp');
      setEmailOtpSentOnce(Boolean(challenge.emailOtpSent));
      setResendCooldown(challenge.emailOtpSent ? 30 : 0);
      setOtpCode('');
      setError(null);
    }
  }, [challenge]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleSendLoginOtp = async (tokenOverride?: string) => {
    const tokenToUse = tokenOverride || challenge?.twoFactorToken;
    if (!tokenToUse || sendingOtp) return;
    setSendingOtp(true);
    setError(null);
    try {
      const res = await authService.sendTwoFactorLoginOtp(tokenToUse);
      setEmailOtpSentOnce(true);
      setResendCooldown(30);
      message.success(res?.message || 'Verification OTP sent to your email.');
    } catch (err) {
      const apiErr = handleApiError(err);
      setError(apiErr.message || 'Failed to send verification code.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleMethodChange = async (methodVal: 'totp' | 'email') => {
    setActiveMethod(methodVal);
    setOtpCode('');
    setError(null);
    if (methodVal === 'email' && challenge && !emailOtpSentOnce) {
      await handleSendLoginOtp(challenge.twoFactorToken);
    }
  };

  const handleVerify2FA = async (codeOverride?: string) => {
    const cleanCode = (codeOverride ?? otpCode).replace(/\D/g, '');
    if (!challenge) return;
    if (cleanCode.length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    setVerifying2FA(true);
    setError(null);
    try {
      await verifyTwoFactorLogin({
        twoFactorToken: challenge.twoFactorToken,
        method: activeMethod,
        code: cleanCode,
      });
      message.success('Login verified! Welcome back.');
      const from = location.state?.from?.pathname || PATH_DASHBOARD.default;
      navigate(from, { replace: true });
    } catch (err) {
      const apiErr = handleApiError(err);
      const errMsg =
        apiErr.message && apiErr.message !== 'An unexpected error occurred'
          ? apiErr.message
          : err instanceof Error
            ? err.message
            : 'Invalid verification code.';
      setError(errMsg);
      message.error(errMsg);
    } finally {
      setVerifying2FA(false);
    }
  };

  const onFinish = async (values: any) => {
    setLoading(true);
    setError(null);

    try {
      const res = await login({
        email: values.email!,
        password: values.password!,
      });

      if (res?.requires2FA) {
        message.info('Please complete two-factor verification to continue.');
        return;
      }

      message.success('Login successful! Welcome back.');

      const from = location.state?.from?.pathname || PATH_DASHBOARD.default;
      navigate(from, { replace: true });
    } catch (err) {
      console.error('Login error:', err);
      const apiError = handleApiError(err);
      const fallbackMessage =
        err instanceof Error
          ? err.message
          : 'Invalid email or password. Please try again.';
      const errorMessage =
        apiError.message && apiError.message !== 'An unexpected error occurred'
          ? apiError.message
          : fallbackMessage;
      setError(errorMessage);
      message.error(errorMessage || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const onFinishFailed = (errorInfo: any) => {
    console.log('Failed:', errorInfo);
  };

  return (
    <Row
      className="auth-page"
      style={{
        minHeight: isMobile ? 'auto' : '100vh',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      <div
        style={{ position: 'absolute', top: '1rem', right: '1rem', zIndex: 10 }}
      >
        <Tooltip title="Toggle theme">
          <Switch
            checkedChildren={<MoonOutlined />}
            unCheckedChildren={<SunOutlined />}
            checked={mytheme === 'dark'}
            onClick={() => dispatch(toggleTheme())}
          />
        </Tooltip>
      </div>
      <AuthLeft />
      {/* <Col xs={24} lg={12}>
        <Flex
          className="auth-form-panel"
          vertical
          align="center"
          justify="center"
          className="text-center"
          style={{ backgroundImage: `url(https://as2.ftcdn.net/v2/jpg/02/58/86/97/1000_F_258869730_KSydnAki0M5lBLRthoTtCfIxkwhA5VzF.jpg)`, height: '100%', padding: '1rem' }}
        >
          <Logo color="white" />
          <Title level={2} className="text-white">
            Welcome back to  {STRINGS.PROJECT.NAME}
          </Title>
          <Text className="text-white" style={{ fontSize: 18 }}>
            A dynamic and versatile multipurpose dashboard utilizing Ant Design,
            React, TypeScript, and Vite.
          </Text>
        </Flex>
      </Col> */}
      <Col xs={24} lg={12}>
        <Flex
          className="auth-form-panel"
          vertical
          align={isMobile ? 'center' : 'flex-start'}
          justify="center"
          gap="middle"
          style={{
            height: '100%',
            padding: '2rem',
            background: colorBgContainer,
          }}
        >
          {challenge ? (
            <div style={{ width: '100%', maxWidth: 420 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  marginBottom: 14,
                }}
              >
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    background: 'linear-gradient(135deg, #9E121F, #8B0D18)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    boxShadow: '0 8px 18px rgba(139, 13, 24, 0.24)',
                    flexShrink: 0,
                  }}
                >
                  <ShieldCheck size={24} />
                </div>
                <div>
                  <Title level={3} style={{ margin: 0 }}>
                    Two-Factor Verification
                  </Title>
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    Account protected for <strong>{challenge.maskedEmail}</strong>
                  </Text>
                </div>
              </div>

              {challenge.availableMethods.length > 1 && (
                <div style={{ marginBottom: 18 }}>
                  <Segmented
                    block
                    size="large"
                    value={activeMethod}
                    onChange={(val) =>
                      handleMethodChange(val as 'totp' | 'email')
                    }
                    options={[
                      {
                        value: 'totp',
                        label: (
                          <Space size={6}>
                            <Smartphone size={15} />
                            <span>Authenticator App</span>
                          </Space>
                        ),
                      },
                      {
                        value: 'email',
                        label: (
                          <Space size={6}>
                            <Mail size={15} />
                            <span>Email OTP</span>
                          </Space>
                        ),
                      },
                    ]}
                  />
                </div>
              )}

              {challenge.availableMethods.length === 1 && (
                <div style={{ marginBottom: 14 }}>
                  <Tag
                    color={activeMethod === 'totp' ? 'purple' : 'blue'}
                    style={{ padding: '4px 10px', fontSize: 12.5 }}
                  >
                    {activeMethod === 'totp'
                      ? 'Authenticator App (TOTP)'
                      : `Email OTP · ${challenge.maskedEmail}`}
                  </Tag>
                </div>
              )}

              {error && (
                <Alert
                  message="Verification Failed"
                  description={error}
                  type="error"
                  closable
                  onClose={() => setError(null)}
                  style={{ width: '100%', marginBottom: 16 }}
                />
              )}

              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 14,
                  padding: '18px 16px',
                  marginBottom: 18,
                }}
              >
                <Text
                  style={{
                    display: 'block',
                    fontSize: 13,
                    color: '#475569',
                    marginBottom: 12,
                  }}
                >
                  {activeMethod === 'totp'
                    ? 'Open Cool Authenticator (or your Authenticator app) and enter the 6-digit security code.'
                    : `Enter the 6-digit verification code sent to ${challenge.maskedEmail}.`}
                </Text>

                {activeMethod === 'totp' && (
                  <div style={{ marginBottom: 12, textAlign: 'center' }}>
                    <a
                      href="https://play.google.com/store/apps/details?id=com.authenticator.fzeetechz"
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        fontSize: 12,
                        color: '#8B0D18',
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <span>Recommended: Cool Authenticator on Google Play</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
                  <Input.OTP
                    length={6}
                    size="large"
                    value={otpCode}
                    onChange={(val) => {
                      setOtpCode(val);
                      if (val.replace(/\D/g, '').length === 6) {
                        handleVerify2FA(val);
                      }
                    }}
                    disabled={verifying2FA}
                  />
                </div>

                {activeMethod === 'email' && (
                  <Flex justify="space-between" align="center">
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {emailOtpSentOnce
                        ? 'Did not receive the email?'
                        : 'Click to send OTP to your email'}
                    </Text>
                    <Button
                      type="link"
                      size="small"
                      icon={<RefreshCw size={13} />}
                      loading={sendingOtp}
                      disabled={resendCooldown > 0}
                      onClick={() => handleSendLoginOtp()}
                    >
                      {resendCooldown > 0
                        ? `Resend in ${resendCooldown}s`
                        : emailOtpSentOnce
                          ? 'Resend OTP'
                          : 'Send OTP'}
                    </Button>
                  </Flex>
                )}
              </div>

              <Space direction="vertical" size={10} style={{ width: '100%' }}>
                <Button
                  type="primary"
                  size="large"
                  block
                  loading={verifying2FA}
                  disabled={otpCode.replace(/\D/g, '').length !== 6}
                  onClick={() => handleVerify2FA()}
                >
                  Verify & Sign In
                </Button>

                <Button
                  type="text"
                  block
                  icon={<ArrowLeft size={15} />}
                  disabled={verifying2FA}
                  onClick={() => {
                    clearTwoFactorChallenge();
                    setOtpCode('');
                    setError(null);
                  }}
                >
                  Back to Email & Password
                </Button>
              </Space>
            </div>
          ) : (
            <>
              <Title className="m-0">Welcome back</Title>
              <span className="auth-form-description">
                Sign in to your Jemini Snacks workspace.
              </span>
              {error && (
                <Alert
                  message="Login Failed"
                  description={error}
                  type="error"
                  closable
                  onClose={() => setError(null)}
                  style={{ width: '100%' }}
                />
              )}
              <Form
                name="sign-up-form"
                layout="vertical"
                labelCol={{ span: 24 }}
                wrapperCol={{ span: 24 }}
                initialValues={{
                  email: '',
                  password: '',
                  remember: true,
                }}
                onFinish={onFinish}
                onFinishFailed={onFinishFailed}
                autoComplete="off"
                requiredMark={false}
              >
                <Row gutter={[8, 0]}>
                  <Col xs={24}>
                    <Form.Item<FieldType>
                      label="Email"
                      name="email"
                      rules={[
                        { required: true, message: 'Please input your email' },
                      ]}
                    >
                      <Input />
                    </Form.Item>
                  </Col>
                  <Col xs={24}>
                    <Form.Item<FieldType>
                      label="Password"
                      name="password"
                      rules={[
                        {
                          required: true,
                          message: 'Please input your password!',
                        },
                      ]}
                    >
                      <Input.Password />
                    </Form.Item>
                  </Col>
                  <Col xs={24}>
                    <Form.Item<FieldType> name="remember" valuePropName="checked">
                      <Checkbox>Remember me</Checkbox>
                    </Form.Item>
                  </Col>
                </Row>
                <Form.Item>
                  <Flex align="center" justify="space-between">
                    <Button
                      type="primary"
                      htmlType="submit"
                      size="middle"
                      loading={loading}
                    >
                      Login
                    </Button>
                    <Button
                      type="text"
                      size="small"
                      onClick={() => navigate(PATH_AUTH.passwordReset)}
                    >
                      Forgot password?
                    </Button>
                  </Flex>
                </Form.Item>
              </Form>
            </>
          )}
          {/* <Divider className="m-0">or</Divider>
          <Flex
            vertical={isMobile}
            gap="small"
            wrap="wrap"
            style={{ width: '100%' }}
          >
            <Button icon={<GoogleOutlined />}>Sign in with Google</Button>
            <Button icon={<FacebookFilled />}>Sign in with Facebook</Button>
            <Button icon={<TwitterOutlined />}>Sign in with Twitter</Button>
          </Flex> */}
        </Flex>
      </Col>
    </Row>
  );
};
