import axios from 'axios';
import {refreshSession,session} from '../../api';

/** Reuse the CRM's authenticated platform session, including token refresh. */
const http=axios.create();
http.interceptors.request.use(config=>{
  const token=session()?.accessToken;
  if(token)config.headers.set('Authorization',`Bearer ${token}`);
  return config;
});
http.interceptors.response.use(response=>response,async error=>{
  const config=error.config,current=session();
  if(error.response?.status===401&&config&&!config.__staffRetried&&current){
    config.__staffRetried=true;
    const next=await refreshSession(current);
    if(next){config.headers.set('Authorization',`Bearer ${next.accessToken}`);return http(config)}
  }
  return Promise.reject(error);
});
export default http;
