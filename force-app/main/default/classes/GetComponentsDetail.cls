public class GetComponentsDetail {
    @AuraEnabled(cacheable=false)
    public static OutputWrapper getRelationship(
        String componentId,
        List<String> otherComponentsId
    ) {
        String soql =
            'SELECT MetadataComponentId, MetadataComponentName, MetadataComponentType, ' +
            'RefMetadataComponentId, RefMetadataComponentName, RefMetadataComponentType ' +
            'FROM MetadataComponentDependency ' +
            'WHERE MetadataComponentType = \'LightningComponentBundle\' ' +
            'AND (MetadataComponentId = \'' + componentId + '\' ' +
            'OR RefMetadataComponentId = \'' + componentId + '\') ' +
            'AND (RefMetadataComponentId IN (\'' +
            String.join(otherComponentsId, '\', \'') +
            '\') OR MetadataComponentId IN (\'' +
            String.join(otherComponentsId, '\', \'') +
            '\'))';

        String endpoint =
            URL.getOrgDomainUrl().toExternalForm() +
            '/services/data/v59.0/tooling/query/?q=' +
            EncodingUtil.urlEncode(soql, 'UTF-8');

        HttpRequest req = new HttpRequest();
        req.setEndpoint(endpoint);
        req.setMethod('GET');
        req.setHeader('Authorization', 'Bearer ' + UserInfo.getSessionId());

        HttpResponse res = new Http().send(req);

        if (res.getStatusCode() != 200) {
            throw new AuraHandledException(res.getBody());
        }

        Map<String, Object> payload =
            (Map<String, Object>) JSON.deserializeUntyped(res.getBody());

        List<Object> records = (List<Object>) payload.get('records');

        OutputWrapper output = new OutputWrapper();
        output.componentId = componentId;
        output.parentComponentIds = new List<String>();
        output.childComponentIds = new List<String>();
        output.apexClasses = new List<String>();

        for (Object obj : records) {
            Map<String, Object> objMap = (Map<String, Object>) obj;

            String refType = (String) objMap.get('RefMetadataComponentType');
            String refName = (String) objMap.get('RefMetadataComponentName');
            String refId = (String) objMap.get('RefMetadataComponentId');
            String metaId = (String) objMap.get('MetadataComponentId');

            if (refType == 'ApexClass') {
                output.apexClasses.add(refName);
            } else if (refType == 'LightningComponentBundle') {
                if (metaId == componentId) {
                    output.childComponentIds.add(refId);
                } else {
                    output.parentComponentIds.add(metaId);
                }
            }
        }

        return output;
    }

    public class OutputWrapper {
        @AuraEnabled public String componentId;
        @AuraEnabled public List<String> parentComponentIds;
        @AuraEnabled public List<String> childComponentIds;
        @AuraEnabled public List<String> apexClasses;
    }
}