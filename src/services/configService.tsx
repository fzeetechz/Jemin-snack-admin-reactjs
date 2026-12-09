import { trashService } from './trashService';
import apiClient from './api/apiClient';

const configService = () => {
  const getConfig = async (params?: any) => {
    try {
      let url = params ? `/config?key=${params}` : `/config`;
      const res = await apiClient.get(url);
      return res.data;
      console.log(res);
    } catch (error) {
      console.log(error);
    }
  };

  const createConfig = async (data: any) => {
    try {
      const res = await apiClient.post('/config/create', data);
      return res.data;
    } catch (error) {
      console.log(error);
    }
  };

  const updateConfig = async (id: any, data: any) => {
    try {
      const res = await apiClient.put(`/config/update/${id}`, data);
      return res.data;
    } catch (error) {
      console.log(error);
    }
  };

  const deleteConfig = (id: string) => trashService.move(id, 'config');

  const getEmailConfig = async () => {
    const res = await apiClient.get('/config/email');
    return res.data;
  };

  const saveEmailConfig = async (data: {
    senderEmail: string;
    displayName?: string;
    appPassword?: string;
  }) => {
    const res = await apiClient.put('/config/email', data);
    return res.data;
  };

  const sendTestEmail = async (data: {
    testEmail: string;
    senderEmail?: string;
    displayName?: string;
    appPassword?: string;
  }) => {
    const res = await apiClient.post('/config/email/test', data);
    return res.data;
  };

  return {
    getConfig,
    createConfig,
    updateConfig,
    deleteConfig,
    getEmailConfig,
    saveEmailConfig,
    sendTestEmail,
  };
};

export default configService;
