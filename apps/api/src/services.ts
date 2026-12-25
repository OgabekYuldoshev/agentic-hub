import type { Database } from "@agentic-hub/db";
import type { QdrantClient } from "@qdrant/js-client-rest";
import type { Logger } from "pino";

import type { Env } from "./core/env.ts";
import { createSecretBox } from "./core/secret-box.ts";
import type { FileStorage } from "./core/storage.ts";
import {
  type AgentStatisticsService,
  createAgentStatisticsService
} from "./modules/agents/agent-statistics.service.ts";
import { type AgentsService, createAgentsService } from "./modules/agents/agents.service.ts";
import { type AiModelsService, createAiModelsService } from "./modules/ai/ai-models.service.ts";
import { type AiProvidersService, createAiProvidersService } from "./modules/ai/ai-providers.service.ts";
import { createFilesService, type FilesService } from "./modules/files/files.service.ts";
import { createGateway, type Gateway } from "./modules/integrations/gateway.ts";
import { createIntegrationsService, type IntegrationsService } from "./modules/integrations/integrations.service.ts";
import { createIndexer, type Indexer } from "./modules/knowledge/indexer.ts";
import { createKnowledgeService, type KnowledgeService } from "./modules/knowledge/knowledge.service.ts";
import { createKnowledgeModel, type KnowledgeModel } from "./modules/knowledge/knowledge-model.ts";
import { createSearch } from "./modules/knowledge/search.ts";
import { createOverviewService, type OverviewService } from "./modules/overview/overview.service.ts";
import { createProfileService, type ProfileService } from "./modules/profile/profile.service.ts";
import { createRolesService, type RolesService } from "./modules/roles/roles.service.ts";
import { createToolRunner, type ToolRunner } from "./modules/tools/toolbox.ts";
import { createToolsService, type ToolsService } from "./modules/tools/tools.service.ts";
import { createUsersService, type UsersService } from "./modules/users/users.service.ts";

export interface Services {
  overview: OverviewService;
  users: UsersService;
  roles: RolesService;
  profile: ProfileService;
  files: FilesService;
  aiProviders: AiProvidersService;
  aiModels: AiModelsService;
  agents: AgentsService;
  agentStatistics: AgentStatisticsService;
  knowledge: KnowledgeService;
  knowledgeModel: KnowledgeModel;
  tools: ToolsService;
  toolRunner: ToolRunner;
  integrations: IntegrationsService;
  /** For the public API only */
  gateway: Gateway;
  /** Works in the background from `start()` to `stop()` */
  knowledgeIndexer: Indexer;
}

interface Dependencies {
  db: Database;
  storage: FileStorage;
  vectors: QdrantClient;
  env: Env;
  logger: Logger;
}

/** Where modules are wired together. */
export function createServices({ db, storage, vectors, env, logger }: Dependencies): Services {
  const users = createUsersService(db, { bootstrapAdmin: env.ADMIN_EMAIL });
  const secrets = createSecretBox(env.AI_KEYS_SECRET);
  const aiModels = createAiModelsService(db, secrets);
  const knowledgeModel = createKnowledgeModel({ db, aiModels, qdrant: vectors, env, logger });
  const aiProviders = createAiProvidersService(db, secrets);
  const agentStatistics = createAgentStatisticsService(db);
  const search = createSearch(db, knowledgeModel);
  const toolRunner = createToolRunner(db, secrets);
  const knowledgeIndexer = createIndexer({ db, storage, knowledgeModel, logger });
  return {
    overview: createOverviewService({ db, statistics: agentStatistics, providers: aiProviders }),
    users,
    roles: createRolesService(db),
    profile: createProfileService(db, users),
    files: createFilesService(db, storage),
    aiProviders,
    aiModels,
    agents: createAgentsService({ db, aiModels, search, toolRunner }),
    agentStatistics,
    knowledge: createKnowledgeService({ db, storage, search, indexer: knowledgeIndexer }),
    knowledgeModel,
    tools: createToolsService(db, secrets),
    toolRunner,
    integrations: createIntegrationsService(db),
    gateway: createGateway(db),
    knowledgeIndexer
  };
}
