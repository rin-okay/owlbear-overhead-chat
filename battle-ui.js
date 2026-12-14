import { callHost } from "./hosting-rpc.js?v=4.7.22";
export function el(tag,text,props={}) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  return Object.assign(node,props);
}
export function button(text,click,title=text) {
  return el("button",text,{type:"button",title,onclick:click});
}
export function field(parent,title,value,options,change) {
  const label = el("label",title);
  const input = el(Array.isArray(options)?"select":"input");
  if (Array.isArray(options)) {
    for (const [key,name] of options) input.add(new Option(name,key));
    input.value = value ?? "";
  } else {
    input.type = options ?? "text";
    if (input.type === "checkbox") input.checked = !!value;
    else input.value = value ?? "";
    if (input.type === "number") input.step = "1";
  }
  input.oninput = () => change(input.type === "checkbox" ? input.checked :
    input.type === "number" ? input.value === "" ? null : input.valueAsNumber : input.value);
  label.append(input);
  parent.append(label);
  return input;
}
export const modes = [["hidden","Hidden"],["2","Halves"],["3","Thirds"],["4","Quarters"],["8","Eighths"],["bar","Exact bar"],["number","Numeric"]];
export const positions = [["above","Above"],["below","Below"]];
export const request = (obr,op,data={}) => callHost(obr,"encounter",{op,...data});
export function report(obr,error) { void obr.notification.show(error.message ?? String(error),"ERROR"); }
