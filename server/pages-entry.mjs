import dashboard from './dashboard-entry.mjs';

// Pages advanced mode protects every route through the same password backend.
// It has no scheduled handler: only an administrator's button creates a backup.
export default {
 fetch(request,env,ctx){
  return dashboard.fetch(request,{...env,AUTH_MODE:'password',BACKUP_MODE:'manual'},ctx);
 }
};
