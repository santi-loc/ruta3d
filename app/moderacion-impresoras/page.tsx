import type { Metadata } from "next";
import { ModerationPanel } from "./panel";
export const metadata: Metadata={title:"Moderación de impresoras | Ruta 3D",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
export default function ModerationPage(){return <ModerationPanel/>;}
