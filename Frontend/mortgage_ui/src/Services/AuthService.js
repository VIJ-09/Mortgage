import api from "../Services/api";

export const login = async (data) => {
  const res = await api.post("/auth/login", data);
  return res.data;
};

export const loginBrokerageAdmin = async (data) => {
  const res = await api.post("/auth/login/brokerage-admin", data);
  return res.data.token; // return only token
};


export const registerBroker = async (data) => {
  const res = await api.post("/auth/register/broker", data);
  return res.data;
};