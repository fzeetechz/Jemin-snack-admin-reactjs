import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Divider,
  Form,
  Input,
  Row,
  Space,
  Spin,
  Tag,
  Typography,
  message,
} from 'antd';
import { CheckCircle2, KeyRound, Mail, RefreshCw, Save, Send, ShieldCheck } from 'lucide-react';
import { useAuth } from 'src/contexts/AuthContext';
import { usePermissions } from 'src/hooks';
import configService from 'src/services/configService';
import { handleApiError } from 'src/services/api/apiClient';

const { Text, Title } = Typography;

type EmailConfigState = {
  senderEmail: string;
  displayName: string;
  hasAppPassword: boolean;
  hasSavedDbPassword?: boolean;
  maskedAppPassword: string;
  source: 'database' | 'default';
  updatedAt?: string | null;
};

const EmailSettingsPage = () => {
  const { user } = useAuth() as any;
  const { canUpdate } = usePermissions();
  const { getEmailConfig, saveEmailConfig, sendTestEmail } = configService();

  const [form] = Form.useForm();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [configMeta, setConfigMeta] = useState<EmailConfigState | null>(null);
  const [testEmail, setTestEmail] = useState('');
  const [testResult, setTestResult] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const canEdit = canUpdate('settings');
  const watchedEmail = Form.useWatch('senderEmail', form);
  const watchedDisplayName = Form.useWatch('displayName', form);

  const loadConfig = async () => {
    try {
      setLoading(true);
      const res = await getEmailConfig();
      const data: EmailConfigState = res?.data || {
        senderEmail: '',
        displayName: 'Jemini Snacks CRM',
        hasAppPassword: false,
        maskedAppPassword: '',
        source: 'default',
      };
      setConfigMeta(data);
      form.setFieldsValue({
        senderEmail: data.senderEmail || '',
        displayName: data.displayName || 'Jemini Snacks CRM',
        appPassword: '',
      });
      setTestEmail((prev) => prev || user?.email || data.senderEmail || '');
    } catch (error) {
      const apiErr = handleApiError(error);
      message.error(apiErr.message || 'Unable to load sender email settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      const cleanEmail = String(values.senderEmail || '').trim().toLowerCase();
      const cleanPass = String(values.appPassword || '').trim();
      const emailChanged =
        Boolean(configMeta?.senderEmail) &&
        configMeta?.senderEmail.toLowerCase() !== cleanEmail;

      if (!cleanPass && (!configMeta?.hasSavedDbPassword || emailChanged)) {
        message.error(
          emailChanged
            ? 'Please enter the Gmail App Password for the updated email address.'
            : 'Please enter the Gmail App Password.'
        );
        return;
      }

      setSaving(true);
      const res = await saveEmailConfig({
        senderEmail: cleanEmail,
        displayName: String(values.displayName || '').trim() || 'Jemini Snacks CRM',
        ...(cleanPass ? { appPassword: cleanPass } : {}),
      });

      const updated: EmailConfigState = res?.data;
      setConfigMeta(updated);
      form.setFieldsValue({
        senderEmail: updated?.senderEmail || cleanEmail,
        displayName: updated?.displayName || values.displayName,
        appPassword: '',
      });
      message.success(res?.message || 'Sender email configuration saved');
    } catch (error: any) {
      if (error?.errorFields) return;
      const apiErr = handleApiError(error);
      message.error(apiErr.message || 'Failed to save sender email settings');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    const cleanRecipient = testEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanRecipient)) {
      setTestResult({
        type: 'error',
        text: 'Please enter a valid recipient email address to send the test email.',
      });
      return;
    }

    try {
      const senderEmailVal = String(form.getFieldValue('senderEmail') || '').trim();
      const displayNameVal = String(form.getFieldValue('displayName') || '').trim();
      const appPasswordVal = String(form.getFieldValue('appPassword') || '').trim();

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmailVal)) {
        setTestResult({
          type: 'error',
          text: 'Please enter a valid Gmail sender email first.',
        });
        return;
      }

      setTesting(true);
      setTestResult(null);
      const res = await sendTestEmail({
        testEmail: cleanRecipient,
        senderEmail: senderEmailVal.toLowerCase(),
        displayName: displayNameVal || 'Jemini Snacks CRM',
        ...(appPasswordVal ? { appPassword: appPasswordVal } : {}),
      });

      const successMsg =
        res?.message || `Test email sent successfully to ${cleanRecipient}`;
      setTestResult({ type: 'success', text: successMsg });
      message.success(successMsg);
    } catch (error) {
      const apiErr = handleApiError(error);
      const errMsg = apiErr.message || 'Failed to send test email';
      setTestResult({ type: 'error', text: errMsg });
      message.error(errMsg);
    } finally {
      setTesting(false);
    }
  };

  const previewName = (watchedDisplayName || configMeta?.displayName || 'Jemini Snacks CRM').trim();
  const previewEmail = (watchedEmail || configMeta?.senderEmail || 'sender@gmail.com').trim();

  if (loading) {
    return (
      <div className="module-page" style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
        <Spin size="large" tip="Loading sender email configuration..." />
      </div>
    );
  }

  return (
    <div className="module-page">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div>
          <Title level={4} style={{ margin: 0 }}>
            Sender Email Configuration
          </Title>
          <Text type="secondary">
            Manage the Gmail account used for quotations, order updates, password OTPs, and HR documents.
          </Text>
        </div>

        <Space>
          <Tag
            color={configMeta?.source === 'database' ? 'green' : 'gold'}
            style={{ padding: '4px 10px', fontSize: 12 }}
          >
            {configMeta?.source === 'database'
              ? 'Active: Custom Database Config'
              : 'Active: Default Fallback'}
          </Tag>
          <Button
            icon={<RefreshCw size={15} />}
            onClick={loadConfig}
            disabled={loading || saving}
          >
            Refresh
          </Button>
        </Space>
      </div>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={14}>
          <Card
            bordered={false}
            title={
              <Space>
                <Mail size={18} />
                <span>Gmail SMTP Credentials</span>
              </Space>
            }
          >
            <Form form={form} layout="vertical" disabled={!canEdit}>
              <Form.Item
                name="displayName"
                label="Display Name"
                rules={[{ required: true, message: 'Display Name is required' }]}
                extra="Shown as the sender name in customer and staff inboxes."
              >
                <Input
                  size="large"
                  placeholder="e.g. Jemini Snacks CRM"
                  maxLength={80}
                />
              </Form.Item>

              <Form.Item
                name="senderEmail"
                label="Gmail Sender Email"
                rules={[
                  { required: true, message: 'Gmail sender email is required' },
                  { type: 'email', message: 'Please enter a valid email address' },
                ]}
                extra="Outgoing emails will be authenticated and sent from this Gmail address."
              >
                <Input
                  size="large"
                  type="email"
                  placeholder="e.g. crm@jeminisnacks.com or account@gmail.com"
                />
              </Form.Item>

              <Form.Item
                name="appPassword"
                label={
                  <Space size={8}>
                    <span>Gmail App Password</span>
                    {configMeta?.hasAppPassword ? (
                      <Tag color="blue" style={{ margin: 0 }}>
                        Saved: {configMeta.maskedAppPassword}
                      </Tag>
                    ) : null}
                  </Space>
                }
                extra={
                  configMeta?.hasSavedDbPassword
                    ? 'Leave blank to keep your existing saved App Password (required only if adding for the first time or changing Gmail address).'
                    : 'Use a 16-character Google App Password (do not use your regular Gmail login password).'
                }
              >
                <Input.Password
                  size="large"
                  prefix={<KeyRound size={15} style={{ color: '#94a3b8' }} />}
                  placeholder={
                    configMeta?.hasSavedDbPassword
                      ? 'Leave blank to keep current password, or enter new App Password'
                      : 'Enter 16-character Google App Password'
                  }
                  autoComplete="new-password"
                />
              </Form.Item>

              <Divider style={{ margin: '16px 0' }} />

              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 10,
                  padding: '12px 14px',
                  marginBottom: 18,
                }}
              >
                <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                  Inbox Sender Preview
                </Text>
                <Text strong style={{ fontSize: 14 }}>
                  &quot;{previewName}&quot; &lt;{previewEmail}&gt;
                </Text>
              </div>

              {canEdit ? (
                <Space>
                  <Button
                    type="primary"
                    size="large"
                    icon={<Save size={16} />}
                    loading={saving}
                    onClick={handleSave}
                  >
                    Save Sender Config
                  </Button>
                </Space>
              ) : (
                <Alert
                  type="warning"
                  showIcon
                  message="View only: You do not have permission to update settings."
                />
              )}
            </Form>
          </Card>
        </Col>

        <Col xs={24} lg={10}>
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Card
              bordered={false}
              title={
                <Space>
                  <Send size={18} />
                  <span>Send Test Email</span>
                </Space>
              }
            >
              <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
                Verify your Gmail address and App Password immediately by sending a live test email.
              </Text>

              <Form layout="vertical">
                <Form.Item label="Recipient Test Email">
                  <Input
                    size="large"
                    type="email"
                    value={testEmail}
                    onChange={(e) => setTestEmail(e.target.value)}
                    placeholder="Enter email address to receive test mail"
                  />
                </Form.Item>

                <Button
                  type="default"
                  size="large"
                  block
                  icon={<Send size={15} />}
                  loading={testing}
                  disabled={!canEdit}
                  onClick={handleSendTest}
                >
                  {testing ? 'Verifying & Sending...' : 'Send Test Email'}
                </Button>
              </Form>

              {testResult ? (
                <Alert
                  style={{ marginTop: 14 }}
                  type={testResult.type}
                  showIcon
                  message={testResult.text}
                />
              ) : null}
            </Card>

            <Card
              bordered={false}
              title={
                <Space>
                  <ShieldCheck size={18} />
                  <span>Gmail Setup Guide</span>
                </Space>
              }
            >
              <Space direction="vertical" size={10} style={{ width: '100%' }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                  <CheckCircle2 size={16} color="#16a34a" style={{ marginTop: 2, flexShrink: 0 }} />
                  <Text style={{ fontSize: 13 }}>
                    Turn on <strong>2-Step Verification</strong> in the Google Account security settings.
                  </Text>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                  <CheckCircle2 size={16} color="#16a34a" style={{ marginTop: 2, flexShrink: 0 }} />
                  <Text style={{ fontSize: 13 }}>
                    Open <strong>App Passwords</strong> in your Google Account and generate a 16-character password for Mail.
                  </Text>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                  <CheckCircle2 size={16} color="#16a34a" style={{ marginTop: 2, flexShrink: 0 }} />
                  <Text style={{ fontSize: 13 }}>
                    Enter the details above, click <strong>Send Test Email</strong>, and save. App Passwords are stored AES-256 encrypted on the server.
                  </Text>
                </div>
              </Space>

              {configMeta?.updatedAt ? (
                <Text type="secondary" style={{ display: 'block', marginTop: 14, fontSize: 12 }}>
                  Last updated: {new Date(configMeta.updatedAt).toLocaleString('en-IN')}
                </Text>
              ) : null}
            </Card>
          </Space>
        </Col>
      </Row>
    </div>
  );
};

export default EmailSettingsPage;
