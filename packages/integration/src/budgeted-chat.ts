import {runChat} from "./chat.ts";
import type {Registry} from "../../providers/src/index.ts";
import type {BudgetLedger,Reservation} from "../../persistence/src/budget.ts";
type Chat=Parameters<typeof runChat>[0];
type Grant={chat:Chat;reservation:Reservation};
export async function runBudgetedChat(input:Grant,registry:Registry,ledger:Pick<BudgetLedger,"reserve">,authorize:(grant:Grant,signal:AbortSignal)=>Promise<boolean>,signal:AbortSignal){
 const grant=structuredClone(input);
 return runChat(grant.chat,registry,async(chat,active)=>{
  active.throwIfAborted();
  if((await authorize({chat:structuredClone(chat),reservation:structuredClone(grant.reservation)},active))!==true)return false;
  active.throwIfAborted();
  ledger.reserve(grant.reservation);
  return true;
 },signal);
}
