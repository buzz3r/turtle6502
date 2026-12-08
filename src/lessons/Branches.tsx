import { ByteBoxes } from './AddressGraphics'
import { CodeBlock } from './CodeBlock'
import { BranchExplorer } from './Explorers'

export function Branches() {
  return (
    <>
      <p className="lead">
        In your source code, a branch names its target: <code>BNE loop</code>. In machine code, it doesn't store the
        target's address at all. It stores how far away the target is. That's called <em>relative</em> addressing, and
        it's only used by the eight branch instructions.
      </p>

      <h2>An offset from the next instruction</h2>
      <p>
        A branch is two bytes: the opcode and a one-byte offset. If the branch is taken, the CPU adds the offset to the
        address of the <em>next</em> instruction, the one that would have run otherwise. The offset is a signed number
        in two's complement, so it can point forwards or backwards:
      </p>
      <ByteBoxes
        asm="bne skip"
        bytes={[
          { value: 0xd0, label: 'opcode', op: true },
          { value: 0x04, label: 'offset +4' },
        ]}
        note="skip the next 4 bytes"
      />
      <ByteBoxes
        asm="bne loop"
        bytes={[
          { value: 0xd0, label: 'opcode', op: true },
          { value: 0xf3, label: 'offset −13' },
        ]}
        note="go back 13 bytes"
      />
      <p>To work out an offset yourself, subtract the address of the next instruction from the target:</p>
      <CodeBlock>{`
; loop is at $0607, the BNE at $0612, so the next instruction is at $0614.
; $0607 - $0614 = -13 = $F3
    bne loop        ; assembles to D0 F3
`}</CodeBlock>
      <p>
        It's fiddly, and a wrong offset sends the program somewhere random. That's one of the best reasons to let an
        assembler do it. Doing it by hand once is still worth it, to see what's in the bytes.
      </p>

      <h2>How far a branch reaches</h2>
      <p>
        One signed byte goes from −128 to +127. So a branch reaches 127 bytes forward and 128 back, counted from the
        next instruction. Drag the target and see when the offset stops fitting:
      </p>
      <BranchExplorer />
      <p>
        In short programs, that's plenty. In a larger one, the assembler eventually reports that a target is out of
        range. The standard fix turns the test around and lets a <code>JMP</code>, which reaches any address, do the
        long trip:
      </p>
      <div className="code-pair">
        <div>
          <div className="code-caption">Doesn't reach</div>
          <CodeBlock>{`
    dex
    bne far_away
`}</CodeBlock>
        </div>
        <div>
          <div className="code-caption">Does</div>
          <CodeBlock>{`
    dex
    beq skip        ; the opposite test, a short hop
    jmp far_away    ; JMP goes anywhere
skip:
`}</CodeBlock>
        </div>
      </div>
      <p>
        A branch that can't reach is also a hint about the program's shape. A loop body of more than a hundred bytes
        probably does several things that could be subroutines. Moving them out with <code>JSR</code> keeps the loop
        short, so its branches reach again, and makes each piece easier to test.
      </p>

      <h2>Code that can move</h2>
      <p>
        Relative addressing has a nice side effect. A branch says “13 bytes back”, not “to $0607”, so it still works
        when the whole program is loaded somewhere else in memory. <code>JMP</code> and <code>JSR</code> store absolute
        addresses, which are wrong as soon as the code moves. Code that only uses branches for its internal jumps can
        be run from any address.
      </p>

      <h2>Summary</h2>
      <ul>
        <li>A branch stores a signed offset, counted from the instruction after the branch.</li>
        <li>Offset = target − (branch address + 2). Negative offsets are stored in two's complement.</li>
        <li>
          The reach is −128 to +127 bytes. For longer distances, branch over a <code>JMP</code>, or split the code into
          subroutines.
        </li>
        <li>Code that only uses branches internally still works when it's moved to another address.</li>
      </ul>
    </>
  )
}
