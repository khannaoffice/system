import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { invoke, describeCapabilities } from "../../packages/core/src/capabilities.ts"
import { listObjects } from "../../packages/core/src/core.ts"

const base = process.env.SITE_URL
const skip = base ? false : "set SITE_URL to run against a live site"
const register = JSON.parse(readFileSync(new URL("../../fixtures/rohankhanna/register.json", import.meta.url), "utf8"))
const first = register.objects[0]
const thread = register.collections[1]

const CALLS = [
  ["ko_search_objects", { query: "mcgill" }],
  ["ko_search_objects", { query: "ile bizard", type: "photograph" }],
  ["ko_search_objects", { query: "zzzzqqqq" }],
  ["ko_read_object", { id: first.id }],
  ["ko_read_object", { id: "ko-doesnotexist" }],
  ["ko_list_relations", { id: register.relations[0].from }],
  ["ko_read_thread", { id: thread.id }],
  ["ko_compare_revisions", { id: first.id, from: first.revisionId, to: first.revisionId }],
  ["ko_read_object", { id: 42 }],
]
const reference = (name, args) => invoke(register, { capability: name, arguments: args })

const viaHttp = async (name, args) => (await fetch(new URL(`/api/v1/operations/${name}/`, base), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ arguments: args }), redirect: "follow" })).json()

test("C-24.5-1 the HTTP API gives the answer the core gives, for every read", { skip }, async () => {
  for (const [name, args] of CALLS) assert.deepEqual(await viaHttp(name, args), reference(name, args), `${name} ${JSON.stringify(args)}`)
  const object = await (await fetch(new URL(`/api/v1/objects/${first.id}/`, base))).json()
  assert.deepEqual(object, reference("ko_read_object", { id: first.id }))
  const page = await (await fetch(new URL("/api/v1/objects/?limit=7&order=title:asc", base))).json()
  assert.deepEqual(page, listObjects(register, { limit: 7, order: "title:asc" }))
  const advertised = (await (await fetch(new URL("/api/v1/capabilities/", base))).json()).data
  assert.deepEqual(advertised.executable.map((c) => c.id).sort(), describeCapabilities().executable.map((c) => c.id).sort())
  assert.ok(advertised.unavailable.length > 0 && advertised.unavailable.every((u) => !advertised.executable.some((e) => e.id === u.capability.id)))
})

test("C-24.5-2 the official MCP client sees the same tools and gets the same answers", { skip }, async () => {
  const client = new Client({ name: "ko-conformance", version: "0.0.0" })
  const transport = new StreamableHTTPClientTransport(new URL("/api/v1/mcp/", base))
  await client.connect(transport)
  try {
    const { tools } = await client.listTools()
    assert.deepEqual(tools.map((t) => t.name).sort(), describeCapabilities().executable.map((c) => c.id).sort())
    for (const t of tools) assert.equal(t.annotations?.readOnlyHint, true, `${t.name} is read-only`)
    for (const [name, args] of CALLS) {
      const result = await client.callTool({ name, arguments: args })
      assert.deepEqual(result.structuredContent, reference(name, args), `${name} ${JSON.stringify(args)}`)
      assert.equal(result.isError, reference(name, args).status !== "ok")
    }
    const { resources } = await client.listResources()
    assert.equal(resources.length, register.objects.length)
    const read = await client.readResource({ uri: `ko://object/${first.id}` })
    assert.deepEqual(JSON.parse(read.contents[0].text), reference("ko_read_object", { id: first.id }))
    await assert.rejects(() => client.callTool({ name: "ko_commit_change", arguments: {} }), /Unknown tool/)
  } finally {
    await client.close()
  }
})

test("C-24.5-3 the human interface's own data operation returns what the API returns", { skip }, async () => {
  for (const type of [undefined, "Event", "Photograph", "System", "Writing"]) {
    for (const order of ["date:desc", "date:asc", "title:asc", "sequence:asc"]) {
      const q = new URLSearchParams({ order, limit: "200", ...(type ? { type } : {}) })
      const http = await (await fetch(new URL(`/api/v1/objects/?${q}`, base), { redirect: "follow" })).json()
      assert.deepEqual(http, listObjects(register, { type, order, limit: 200 }), `${type ?? "all"} ${order}`)
    }
  }
})
