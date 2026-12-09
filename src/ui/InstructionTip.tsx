import { useId } from 'react'
import { MNEMONICS } from '../emu/mnemonics'

/** An inline code snippet that explains its instruction on hover or focus. */
export function InstructionTip({ mnemonic, children }: { mnemonic: string; children: string }) {
  const id = useId()
  const info = MNEMONICS[mnemonic]
  return (
    <span className="tip" tabIndex={0} aria-describedby={id}>
      <code>{children}</code>
      <span className="tip-box" role="tooltip" id={id}>
        <span className="tip-head">
          <b>{mnemonic}</b> {info.name}
        </span>
        <span className="tip-does">{info.does}</span>
        <span className="tip-flags">{info.flags ? `Changes: ${info.flags}` : 'Changes no flags'}</span>
      </span>
    </span>
  )
}
