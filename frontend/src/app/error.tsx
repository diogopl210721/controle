'use client'
export default function Falha({ reset }: { reset: () => void }) { return <main className="centro"><h1>Algo deu errado nesta tela</h1><button className="botao" onClick={reset}>Tentar de novo</button></main> }
