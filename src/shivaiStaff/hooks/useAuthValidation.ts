export function usePasswordValidation(password:string,_email='',_mode='signup'){
  const requirements={length:password.length>=8,lowercase:/[a-z]/.test(password),uppercase:/[A-Z]/.test(password),number:/\d/.test(password),special:/[@$!%*?&]/.test(password)};
  const isValid=Object.values(requirements).every(Boolean);
  return {requirements,isValid,error:isValid?null:'Use 8 characters, upper and lower case, a number and one of @$!%*?&.'};
}
