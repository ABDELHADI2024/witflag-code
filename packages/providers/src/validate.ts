import type {Message,Request} from "./index.ts";
export const validImage=(image:any)=>!!image&&["image/png","image/jpeg","image/webp"].includes(image.mediaType)&&typeof image.data==="string"&&image.data.length<=2796204&&image.data.length%4===0&&/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(image.data);
export const validImages=(message:Message)=>message.images===undefined||(message.role==="user"&&Array.isArray(message.images)&&message.images.length>0&&message.images.length<=4&&message.images.every(validImage));
export const validRequest=(request:Request,modelIds:Set<string>):void=>{
 if(!modelIds.has(request.modelId)||!Array.isArray(request.messages)||request.messages.length>128||Buffer.byteLength(JSON.stringify(request.messages))>6000000)throw Error("Invalid request");
 for(const m of request.messages){if(!["system","user","assistant","tool"].includes(m.role)||typeof m.content!=="string"||(m.role==="tool"&&typeof m.toolCallId!=="string")||!validImages(m))throw Error("Invalid request");}
 if(request.tools!==undefined&&(!Array.isArray(request.tools)||request.tools.length>64))throw Error("Invalid request");
};
