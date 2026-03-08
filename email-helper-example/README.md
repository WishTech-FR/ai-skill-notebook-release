## Create a Skill to Share with Others

Once you have built a specialized skill and want to share it on AI Skill Notebook, follow the steps below.

## Folder Structure

- `SKILL.md`: describes what the skill does and how the AI should use it
- `docs/Readme.md`: explains to users how to use the skill
- _(Optional)_ `references/*.md`: supplementary files that help support `SKILL.md`
- _(Optional)_ `src/*`: JavaScript and JSON files that allow the skill to run programs for users
  - `src/tool.schema.json`: a JSON schema that tells the AI how to call the tool
  - `src/index.js`: the entry point of the tool

> If the skill does not use any JavaScript program, then `SKILL.md` and `docs/Readme.md` are the only required files.

## Example: Email Helper Skill

You can find the whole program : [Email Helper](https://github.com/WishTech-FR/ai-skill-notebook-release/tree/main/email-helper-example)

Let’s use an email helper skill as an example. This skill can read and send emails for the user, and it needs the user’s login credentials to access the mailbox.

> AI Skill Notebook uses a secure vault mechanism to store the user’s login and password in the system, so the AI does not directly read the raw credentials.

## `SKILL.md`

Here is an example `SKILL.md` file:

```
# Email Helper

## 0/ Core Skill Capability

- Goal: read and send emails for the user.

## 1/ Language

Reply in the user’s language.

## 2/ Input Information

**accountRef** = `<value to override>`

**imap_host** = `<value to override>`

**imap_port** = `<value to override>`

**smtp_host** = `<value to override>`

**smtp_port** = `<value to override>`

1. If these input values are written in `override.md`, use them.
2. If they are not in `override.md`, look them up in `references/email_providers.md`.
3. If they are not found in `references/email_providers.md`, ask the user to provide them.

## 3/ Runtime Contract

- Tool schema: `tool.schema.json`
- Handler entry: `src/index.js`
- Secrets policy:
  - Do not print or persist the raw password outside the vault.
  - IMAP/SMTP server settings are runtime action parameters (or defaults stored in `override.md`).

## 4/ Output Content

1. Call the app-level tool `aisn_list_credential_accounts` first.
2. If no account refs exist, ask the user to create credentials in Password Manager first.
3. Use `mail_list_messages` to scan the mailbox (supports `query`, `afterIso`, `beforeIso`, and optional IMAP parameters).
4. Use `mail_get_message` with `uid` when the full body or attachments are needed.
5. Use `mail_send_email` only after the user confirms the reply content (supports optional SMTP parameters).
6. Reuse the same `accountRef` in future sessions.
7. If a non-default mail server configuration is needed, ask the user once and persist the defaults in `override.md`.

# MUST DO

- Update `accountRef` and the Input Information in `override.md` inside this skill folder whenever needed.
```

**Important point 1)**

`Tool schema: tool.schema.json` — this line tells the AI how to use your program.

**Important point 2)**

`Handler entry: src/index.js` — this line tells the AI where the entry point of your program is.

**Important point 3)**

`Call app-level tool aisn_list_credential_accounts first` — this line tells the AI how to obtain `accountRef`.

## `docs/Readme.md`

This file explains to users how to use the skill. Here is an example:

```
> This skill will ask for your login and password

# Overview
This skill can add 2 numbers for you.

# Before You Begin
Make sure you have already added your login and password in Password Manager (top-right settings icon -> Password Manager).

Optionally, you can override these values in your `override.md` file.

**accountRef** = `<value to override>`
**imap_host** = `<value to override>`
**imap_port** = `<value to override>`
**smtp_host** = `<value to override>`
**smtp_port** = `<value to override>`

# How to Use
Example: "show me all emails from today"

## Advanced Usage
You can add common operations to `override.md`, for example:

When I say “help me check the latest emails,” read unread emails from the last 5 days, classify them, and handle them as follows:
- Shopping: forward to `invoice.me@myemail.com` and mark as read
- Partnerships: forward to `tom@company.com` and mark as read
- Other emails that cannot be classified:
  - Important emails: convert them into a markdown file using the email summary template below, and save it as `mails/important-<date>.md`
  - Unimportant emails: mark them as read directly

Email template
# <Date> Important Email Summary
## <Email Title 1>
- Sender email:
- Sender name:
- Email content:
- Suggested reply:
## <Email Title 2>
- Sender email:
- Sender name:
- Email content:
- Suggested reply:
(and so on until the final email...)

> This skill will use your login and password to:
> connect to your email service provider and sign in to your mailbox account.
```

The `README.md` file is written for end users, so you can write it however you like. Its purpose is simply to help users understand how to use the skill.

However, if the skill needs to use the user’s login credentials, you must include this line at the top of `README.md`:

```
> This skill will ask for your login and password
```

And you must include this block at the bottom of `README.md`:

```
> This skill will use your login and password to:
> (reason why you need the login and password)
```

## `references/email_providers.md`

This is a helper file for `SKILL.md`. It records IMAP and SMTP settings for common email providers, so users do not need to look them up themselves.

```
| Provider | Protocol | Server | Port | Security |
|---|---|---|---:|---|
| Google Gmail | IMAP | imap.gmail.com | 993 | SSL |
| Google Gmail | POP | pop.gmail.com | 995 | SSL |
| Google Gmail | SMTP | smtp.gmail.com | 465 | SSL |
| Google Gmail | SMTP | smtp.gmail.com | 587 | TLS |

(...other providers)
```

## Program Files

AI Skill Notebook allows creators to provide JavaScript programs, although this is optional. In this example, the skill uses `imapflow`, `mailparser`, and `nodemailer` to read and send emails, and uses `@vercel/ncc` to bundle the JavaScript files.

### Initialize the Project

Initialize the project and install dependencies just as you would for any standard JavaScript project.

```
# Initialize the project
npm init -y

# Install dependencies
npm i imapflow
npm i mailparser
npm i nodemailer
```

Install the bundler:

```
npm i -D @vercel/ncc
```

### AI Interface (`src/tool.schema.json`)

To let the AI know how to use your program, you need to provide an interface file named `tool.schema.json`. This file is written in a JSON format similar to [OpenAPI](https://swagger.io/specification/). Although AI can understand many types of interface files, OpenAPI-style schemas are familiar to most programmers and are easy to understand.

```
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "name": "email-helper",
  "version": "1.2.0",
  "auth": {
    "provider": "email",
    "strategy": "account_ref_password"
  },
  "handler": {
    "entry": "src/index.js"
  },
  "$defs": {
    "imapConfig": {
      "type": "object",
      "properties": {
        "host": {
          "type": "string"
        },
        "port": {
          "type": "integer",
          "minimum": 1,
          "maximum": 65535,
          "default": 993
        },
        "secure": {
          "type": "boolean",
          "default": true
        },
        "username": {
          "type": "string"
        },
        "password": {
          "type": "string"
        },
        "mailbox": {
          "type": "string",
          "default": "INBOX"
        }
      }
    },
    "smtpConfig": {
      "type": "object",
      "properties": {
        "host": {
          "type": "string"
        },
        "port": {
          "type": "integer",
          "minimum": 1,
          "maximum": 65535,
          "default": 465
        },
        "secure": {
          "type": "boolean",
          "default": true
        },
        "username": {
          "type": "string"
        },
        "password": {
          "type": "string"
        }
      }
    }
  },
  "actions": [
    {
      "name": "mail_list_messages",
      "description": "List messages via IMAP with optional text query and time filter.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "accountRef": {
            "type": "string",
            "minLength": 3,
            "default": "mail/main",
            "description": "Optional stored credential reference. If omitted, you can pass credentials directly in imap."
          },
          "imap": {
            "$ref": "#/$defs/imapConfig"
          },
          "query": {
            "type": "string",
            "default": ""
          },
          "queryMode": {
            "type": "string",
            "enum": [
              "auto",
              "imap_body",
              "gmail_raw"
            ],
            "default": "auto"
          },
          "afterIso": {
            "type": "string",
            "format": "date-time"
          },
          "beforeIso": {
            "type": "string",
            "format": "date-time"
          },
          "maxResults": {
            "type": "integer",
            "minimum": 1,
            "maximum": 100,
            "default": 20
          },
          "includeBody": {
            "type": "boolean",
            "default": false
          }
        }
      }
    },
    {
      "name": "mail_get_message",
      "description": "Get a single message by IMAP UID and parse the full body and attachments.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "accountRef": {
            "type": "string",
            "minLength": 3,
            "default": "mail/main",
            "description": "Optional stored credential reference. If omitted, you can pass credentials directly in imap."
          },
          "imap": {
            "$ref": "#/$defs/imapConfig"
          },
          "uid": {
            "type": "integer",
            "minimum": 1
          },
          "id": {
            "type": "string"
          }
        },
        "anyOf": [
          {
            "required": [
              "uid"
            ]
          },
          {
            "required": [
              "id"
            ]
          }
        ]
      }
    },
    {
      "name": "mail_mark_read",
      "description": "Mark one or more messages as read via IMAP using message UIDs.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "accountRef": {
            "type": "string",
            "minLength": 3,
            "default": "mail/main",
            "description": "Optional stored credential reference. If omitted, you can pass credentials directly in imap."
          },
          "imap": {
            "$ref": "#/$defs/imapConfig"
          },
          "uid": {
            "type": "integer",
            "minimum": 1
          },
          "uids": {
            "type": "array",
            "items": {
              "type": "integer",
              "minimum": 1
            },
            "minItems": 1
          },
          "id": {
            "type": "string"
          },
          "ids": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "minItems": 1
          }
        },
        "anyOf": [
          {
            "required": [
              "uid"
            ]
          },
          {
            "required": [
              "uids"
            ]
          },
          {
            "required": [
              "id"
            ]
          },
          {
            "required": [
              "ids"
            ]
          }
        ]
      }
    },
    {
      "name": "mail_send_email",
      "description": "Send an email via SMTP.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "accountRef": {
            "type": "string",
            "minLength": 3,
            "default": "mail/main",
            "description": "Optional stored credential reference. If omitted, you can pass credentials directly in smtp."
          },
          "smtp": {
            "$ref": "#/$defs/smtpConfig"
          },
          "from": {
            "type": "string"
          },
          "to": {
            "type": "string"
          },
          "cc": {
            "type": "string"
          },
          "bcc": {
            "type": "string"
          },
          "subject": {
            "type": "string"
          },
          "bodyText": {
            "type": "string"
          },
          "bodyHtml": {
            "type": "string"
          },
          "inReplyTo": {
            "type": "string"
          },
          "references": {
            "type": "string"
          }
        },
        "required": [
          "to",
          "subject"
        ],
        "anyOf": [
          {
            "required": [
              "bodyText"
            ]
          },
          {
            "required": [
              "bodyHtml"
            ]
          }
        ]
      }
    }
  ]
}
```

In this schema:

- `handler`: the program entry point
- `name`: the action name
- `description`: what the action does
- `inputSchema`: the parameters required when calling the action
  - `accountRef`: the account ID for the credentials the user stored in Password Manager, which the program uses to retrieve the login information
  - any other variables required by the action

### Program (`src/handler.js`)

Your `handler.js` file must include a `run` function and export it.

- `async function run(input)`
- `module.exports = { run }`

Inside the `run` function, you handle the appropriate behavior based on the action name. The action list is defined in `src/tool.schema.json`.

```
function normalizeSecret(secret) {
  const root = asObject(secret);
  const username = asString(root.username || root.user || root.email);
  const password = asString(root.password || root.pass);
  const hint = asString(root.hint || "");
  const createdAtMs = asInt(root.createdAtMs, 0) || nowMs();
  return {
    username,
    password,
    hint,
    createdAtMs,
  };
}

async function resolveAccountSecret(context, accountRef) {
  if (!context || typeof context.resolveAccountRef !== "function") {
    throw new Error("resolveAccountRef is unavailable");
  }
  const payload = await Promise.resolve(context.resolveAccountRef(accountRef));
  const secret = normalizeSecret(payload);
  if (!secret.username || !secret.password) {
    throw new Error("Stored credentials are invalid.");
  }
  return secret;
}

async function listMessages(args, context) {
  // verify that args contains accountRef
  const hasExplicitAccountRef = Object.prototype.hasOwnProperty.call(args || {}, "accountRef");
  // make sure accountRef is a string
  const requestedRef = asString(args && args.accountRef);
  // get the secret from the system
  const secret = await resolveAccountSecret(context, hasExplicitAccountRef);
  // (your program) connect to the mailbox
  await connectToMailbox(secret.username, secret.password);
}

async function run(input) {
  const req = asObject(input);
  const action = asString(req.action);
  const args = asObject(req.args);
  const context = asObject(req.context);

  if (action === "mail_list_messages") {
    const data = await listMessages(args, context);
    return { ok: true, data };
  }

  if (action === "mail_get_message") {
    const data = await getMessage(args, context);
    return { ok: true, data };
  }

  if (action === "mail_mark_read") {
    const data = await markRead(args, context);
    return { ok: true, data };
  }

  if (action === "mail_send_email") {
    const data = await sendEmail(args, context);
    return { ok: true, data };
  }

  return { ok: false, error: `Unsupported action: ${action}` };
}

module.exports = { run };
```

The key point is that AI Skill Notebook provides a `context.resolveAccountRef` function, which you can call to retrieve the corresponding login credentials.

## Bundle the Program

Because users will not install npm dependencies themselves, you need to bundle all dependencies into JavaScript files. The following command builds the bundled output into the `dist` directory:

```
npx ncc build src/handler.js -o dist
```

## Publish the Skill

When publishing a skill, in addition to filling in the basic skill information, you also need to upload the required files.

- `SKILL.md`
- `Docs` _(optional)_: documentation files for users, including at least one `README.md` file in the primary language; you can also include others such as `README_FR.md` or `README_DE.md`
- `References` _(optional)_: optional supporting files for `SKILL.md`
- `Source code` _(optional)_: program files. In this example, you need to upload:
  - `tool.schema.json`
  - `dist/index.js`
  - `dist/worker.js`
