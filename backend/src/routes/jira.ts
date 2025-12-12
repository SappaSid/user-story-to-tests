import express, { Router, Request, Response } from 'express'

const router = Router()

interface JiraSearchResponse {
  issues?: Array<{
    key: string
    fields: {
      summary: string
      description?: string
    }
  }>
}

/**
 * POST /api/jira/search
 * Proxy Jira REST API calls from frontend
 * Body: {
 *   baseUrl: string,
 *   email: string,
 *   apiToken: string,
 *   projectKey: string
 * }
 */
router.post('/search', async (req: Request, res: Response) => {
  try {
    console.log('[Jira Proxy] Received request:', { body: req.body })

    const { baseUrl, email, apiToken, projectKey } = req.body

    if (!baseUrl || !email || !apiToken || !projectKey) {
      console.error('[Jira Proxy] Missing fields:', { baseUrl: !!baseUrl, email: !!email, apiToken: !!apiToken, projectKey: !!projectKey })
      res.status(400).json({
        error: 'Missing required fields: baseUrl, email, apiToken, projectKey'
      })
      return
    }

    // Construct Jira API URL
    const base = baseUrl.replace(/\/+$/, '')
    const jql = `project=${projectKey} AND issuetype = Story ORDER BY updated DESC`
    const url = `${base}/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}&fields=summary,description`

    console.log('[Jira Proxy] Calling Jira URL:', url)

    // Create Basic Auth header
    const auth = Buffer.from(`${email}:${apiToken}`).toString('base64')

    // Call Jira API
    const jiraResponse = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Basic ${auth}`,
        Accept: 'application/json',
        'Content-Type': 'application/json'
      }
    })

    console.log('[Jira Proxy] Jira response status:', jiraResponse.status)

    if (!jiraResponse.ok) {
      const errorText = await jiraResponse.text()
      console.error(`[Jira Proxy] Jira API error: ${jiraResponse.status} ${jiraResponse.statusText}`, errorText)
      res.status(jiraResponse.status).json({
        error: `Jira API error: ${jiraResponse.status} ${jiraResponse.statusText}`,
        details: errorText
      })
      return
    }

    const data = await jiraResponse.json() as JiraSearchResponse
    console.log('[Jira Proxy] Success, returning data with', data.issues?.length || 0, 'issues')
    res.json(data)
  } catch (error) {
    console.error('[Jira Proxy] Error:', error)
    res.status(500).json({
      error: 'Failed to fetch from Jira',
      details: error instanceof Error ? error.message : String(error)
    })
  }
})

export { router as jiraRouter }
