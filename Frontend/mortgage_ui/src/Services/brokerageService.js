import axios from "axios";

const API = "https://localhost:7171/api";

export const getBrokersUnderMe = async (token) => {
  return axios.get(`${API}/auth/with-admin`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
};

