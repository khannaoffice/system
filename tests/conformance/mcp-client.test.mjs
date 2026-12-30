import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { Client, InMemoryTransport } from "@modelcontextprotocol/client"
import { invoke, describeCapabilities } from "../../packages/core/src/capabilities.ts"
import { CURRENT_PROTOCOL, handleMessage, HANDSHAKE_PROTOCOLS } from "../../packages/adapters/mcp/src/mcp.ts"

const register = JSON.parse(readFileSync(new URL("../../fixtures/rohankhanna/register.json", import.meta.url), "utf8"))

async function connected(mode) {
  const [near, far] = InMemoryTransport.createLinkedPair()
  far.onmessage = (message) => {
    const reply = handleMessage(register, message)
    if (reply) far.send(reply)
  }
  await far.start()
  const client = new Client({ name: "conformance", version: "1.0.0" }, { versionNegotiation: { mode } })
  await client.connect(near)
  return client
}

for (const [name, mode, version] of [["current", { pin: CURRENT_PROTOCOL }, CURRENT_PROTOCOL], ["handshake", "legacy", HANDSHAKE_PROTOCOLS[0]]]) {
  test(`the official client reads the register over the ${name} protocol`, async () => {
    const client = await connected(mode)
    try {
      assert.equal(client.getNegotiatedProtocolVersion(), version)
      const { tools } = await client.listTools()
      assert.deepEqual(tools.map((t) => t.name).sort(), describeCapabilities().executable.map((c) => c.id).sort())
      const id = register.objects[0].id
      for (const [tool, args] of [["ko_search_objects", { query: "mcgill" }], ["ko_read_object", { id }], ["ko_read_object", { id: "ko-doesnotexist" }]]) {
        const answer = await client.callTool({ name: tool, arguments: args })
        assert.deepEqual(answer.structuredContent, invoke(register, { capability: tool, arguments: args }))
      }
      const { resources } = await client.listResources()
      assert.equal(resources.length, register.objects.length)
      const read = await client.readResource({ uri: `ko://object/${id}` })
      assert.equal(JSON.parse(read.contents[0].text).data.id, id)
      await assert.rejects(() => client.callTool({ name: "ko_commit_change", arguments: {} }), /Unknown tool/)
    } finally {
      await client.close()
    }
  })
}
