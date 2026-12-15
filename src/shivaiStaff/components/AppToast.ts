const emit=(message:string,error=false)=>window.dispatchEvent(new CustomEvent('shivai-staff-toast',{detail:{message,error}}));
export default {success:(message:string)=>emit(message),error:(message:string)=>emit(message,true),info:(message:string)=>emit(message)};
